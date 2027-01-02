import { expect, it } from 'bun:test'
import { app } from '../../src/app'
import { config } from '../../src/libs/config'
import { db } from '../../src/libs/db'
import { auditEvents } from '../../src/libs/db/table'
import { queueClient } from '../../src/libs/queue'
import { assertTestDatabase } from '../database-safety'

it('uses Eden over HTTP and handles signed-out users', async () => {
	const { createClient } = await import('../../examples/eden-client')
	const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch })
	try {
		const client = createClient(server.url.origin)
		expect(await client.health()).toBe('ok')
		expect(await client.currentUser()).toBeNull()
		const spec = (await (await fetch(new URL('/openapi.json', server.url))).json()) as {
			paths: Record<string, unknown>
		}
		expect(spec.paths['/api/v1/projects']).toBeUndefined()
	} finally {
		await server.stop(true)
	}
})

it('processes a read-only audit count in its own queue', async () => {
	const { auditCountQueue, installAuditCount, enqueueAuditCount, workAuditCount } = await import(
		'../../examples/background-job'
	)
	assertTestDatabase(config.TEST_DATABASE_URL, config.DATABASE_URL, config.NODE_ENV)
	const action = crypto.randomUUID()
	await db.insert(auditEvents).values({ action, entityType: 'user', entityId: 'example' })
	const client = (role: 'migration' | 'producer' | 'worker') =>
		queueClient(config.TEST_DATABASE_URL, role, 2)
	const migration = client('migration')
	try {
		await migration.start()
		await installAuditCount(migration)
	} finally {
		await migration.stop()
	}
	const producer = client('producer')
	const worker = client('worker')
	try {
		await producer.start()
		await worker.start()
		const id = await enqueueAuditCount(producer, action)
		await workAuditCount(worker, db)
		const deadline = Date.now() + 5000
		while (Date.now() < deadline) {
			const [job] = await producer.findJobs(auditCountQueue, { id })
			if (job.state === 'completed') {
				expect(job.output).toEqual({ count: 1 })
				return
			}
			await Bun.sleep(50)
		}
		throw new Error('Audit count did not complete')
	} finally {
		await worker.stop()
		await producer.stop()
	}
}, 10000)
