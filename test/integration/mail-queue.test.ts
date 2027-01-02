import { expect, it } from 'bun:test'
import { config } from '../../src/libs/config'
import { sql } from '../../src/libs/db'
import { assertTestDatabase } from '../database-safety'

for (const mode of ['separate', 'embedded'])
	it(mode +
		' queues encrypted mail across processes and drains a retried delivery on SIGTERM', async () => {
		assertTestDatabase(config.TEST_DATABASE_URL, config.DATABASE_URL, config.NODE_ENV)
		const production = {
			NODE_ENV: 'production',
			BETTER_AUTH_URL: 'https://api.example.com',
			ALLOWED_ORIGINS: 'https://app.example.com',
			WORKER_MODE: mode,
			DATABASE_URL: config.TEST_DATABASE_URL,
			BETTER_AUTH_SECRET: 'test-only-explicit-secret-0123456789abcdef',
		}
		const producer = Bun.spawnSync({
			cmd: [
				process.execPath,
				'--no-env-file',
				'-e',
				`
			globalThis.fetch = () => { throw new Error('unexpected delivery in API') }
			const { mailer, producer } = await import('./src/libs/mailer')
			await producer.start()
			await mailer.send({ to: 'delivered@resend.dev', subject: 'Reset', text: 'private-link' })
			await producer.stop()
		`,
			],
			env: production,
		})
		expect(producer.exitCode).toBe(0)
		const [job] =
			await sql`select id, data, state from pgboss.job where name = 'auth-email' and state = 'created'`
		expect(job.state).toBe('created')
		expect(JSON.stringify(job.data)).not.toMatch(/private-link|delivered@resend.dev/)
		const worker = Bun.spawn({
			cmd: [
				process.execPath,
				'--no-env-file',
				'-e',
				`
			let key
			globalThis.fetch = async (url, options) => {
				const request = new Request(url, options)
				const mail = await request.json()
				if (mail.text !== 'private-link' || mail.to !== 'delivered@resend.dev') process.exit(2)
				const current = request.headers.get('idempotency-key')
				if (!current) process.exit(3)
				if (!key) {
					key = current
					return new Response(null, { status: 429 })
				}
				if (key !== current) process.exit(4)
				process.kill(process.pid, 'SIGTERM')
				await Bun.sleep(100)
				return Response.json({ id: 'accepted' })
			}
			if (process.env.WORKER_MODE === 'embedded') {
				const { config } = await import('./src/libs/config')
				config.PORT = 0
				await import('./src/index')
			} else await import('./src/worker')
		`,
			],
			env: { ...production, RESEND_API_KEY: 'test-only', RESEND_FROM: 'auth@example.com' },
			stdout: 'pipe',
			stderr: 'pipe',
		})
		const deadline = setTimeout(() => worker.kill('SIGKILL'), 16000)
		try {
			expect(await worker.exited).toBe(0)
			expect(await worker.stdout.text()).not.toMatch(/private-link|delivered@resend.dev/)
			const [result] = await sql`select state, retry_count from pgboss.job where id = ${job.id}`
			expect(result).toMatchObject({ state: 'completed', retry_count: 1 })
		} finally {
			clearTimeout(deadline)
		}
	}, 20000)
