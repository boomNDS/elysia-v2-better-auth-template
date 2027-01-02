import { describe, expect, it } from 'bun:test'

import { assertTestDatabase } from '../database-safety'

const productionDefaults = {
	NODE_ENV: 'production',
	DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:1/app',
	BETTER_AUTH_URL: 'https://api.example.com',
	ALLOWED_ORIGINS: 'https://app.example.com',
}
const production = {
	...productionDefaults,
	BETTER_AUTH_SECRET: 'test-only-explicit-secret-0123456789abcdef',
}

const runIsolated = (args: string | string[], env: Record<string, string | undefined>) =>
	Bun.spawnSync({
		cmd: [process.execPath, '--no-env-file', ...(typeof args === 'string' ? [args] : args)],
		env: {
			...(env.NODE_ENV === 'production' ? productionDefaults : {}),
			PATH: process.env.PATH ?? '',
			...env,
		},
		stdout: 'pipe',
		stderr: 'pipe',
	})

describe('configuration safety', () => {
	it('refuses to seed a production or remote database', () => {
		for (const [mode, host] of [
			['production', '127.0.0.1'],
			['development', 'remote.invalid'],
		]) {
			const result = runIsolated('scripts/seed.ts', {
				NODE_ENV: mode,
				BETTER_AUTH_SECRET: 'test-only-explicit-secret-0123456789abcdef',
				DATABASE_URL: `postgres://postgres:postgres@${host}:1/app`,
			})
			expect(result.exitCode).not.toBe(0)
			expect(result.stderr.toString()).toContain('Refusing to seed')
		}
	})

	it('loads the production API without worker credentials', () => {
		const result = runIsolated('src/app.ts', production)
		expect(result.exitCode).toBe(0)
	})

	it('requires Resend configuration before starting either production worker', () => {
		for (const entry of ['src/worker.ts', 'src/index.ts']) {
			for (const config of [{ RESEND_API_KEY: 'test-only' }, { RESEND_FROM: 'auth@example.com' }]) {
				const result = runIsolated(entry, {
					...production,
					WORKER_MODE: entry === 'src/index.ts' ? 'embedded' : 'separate',
					...config,
				})
				expect(result.exitCode).not.toBe(0)
				expect(result.stderr.toString()).toContain('RESEND_')
			}
		}
	})

	it('sends through Resend and keeps provider errors and message contents out of logs', () => {
		const result = runIsolated(
			[
				'-e',
				`
			import assert from 'node:assert/strict'
			import { resendMailer } from './src/libs/mailer/resend'
			const mailer=resendMailer()
			const mail = { to: 'delivered@resend.dev', subject: 'Reset', text: 'private-link' }
			const requests = []
			globalThis.fetch = async (url, options) => {
				requests.push(new Request(url, options))
				return requests.length === 1 ? Response.json({ id: 'sent' }) :
					Response.json({ message: 'private-provider-detail' }, { status: 429 })
			}
			await mailer.send(mail)
			await assert.rejects(mailer.send(mail), /Email delivery failed/)
			const [first, second] = requests
			assert.equal(first.url, 'https://api.resend.com/emails')
			assert.equal(first.method, 'POST')
			assert.equal(first.headers.get('authorization'), 'Bearer test-only')
			assert.deepEqual(await first.json(), { ...mail, from: 'auth@example.com' })
			const key = first.headers.get('idempotency-key')
			assert.ok(key && key === second.headers.get('idempotency-key'))
		`,
			],
			{
				NODE_ENV: 'production',
				BETTER_AUTH_SECRET: 'test-only-explicit-secret-0123456789abcdef',
				RESEND_API_KEY: 'test-only',
				RESEND_FROM: 'auth@example.com',
			},
		)
		expect(result.exitCode).toBe(0)
		const logs = result.stdout.toString() + result.stderr.toString()
		expect(logs).toContain('email delivery failed')
		expect(logs).not.toMatch(/private-link|private-provider-detail|test-only|delivered@resend.dev/)
	})

	it('allows disposable local targets and rejects ambiguous or remote reset targets', () => {
		const application = 'postgres://postgres:postgres@localhost:5432/app'
		for (const host of ['localhost', '127.0.0.1', '[::1]', 'db-test']) {
			expect(() =>
				assertTestDatabase(
					`postgres://postgres:postgres@${host}:5433/app_test`,
					application,
					'test',
				),
			).not.toThrow()
		}
		for (const url of [
			'postgres://postgres:postgres@production.example/app_test',
			'postgres://postgres:postgres@localhost/app_test?database=app',
			'postgres://postgres:postgres@localhost/app_test#fragment',
			'postgres://postgres:postgres@localhost/app',
			'postgres://postgres:postgres@localhost/%ZZ_test',
			'https://localhost/app_test',
			'not-a-url',
		])
			expect(() => assertTestDatabase(url, application, 'test')).toThrow(
				'Refusing test database reset',
			)
		expect(() =>
			assertTestDatabase(
				'postgres://postgres:postgres@localhost/%61pp_test',
				'postgres://other:password@127.0.0.1/app_test',
				'test',
			),
		).toThrow('Refusing test database reset')
	})

	it('rejects missing and development secrets in production', () => {
		for (const secret of [
			undefined,
			'dev-only-insecure-secret-change-me-0000000000',
			' '.repeat(40),
			'short',
		]) {
			const result = runIsolated('src/libs/config.ts', {
				NODE_ENV: 'production',
				...(secret === undefined ? {} : { BETTER_AUTH_SECRET: secret }),
			})
			expect(result.exitCode).not.toBe(0)
			expect(result.stderr.toString()).toContain('BETTER_AUTH_SECRET')
		}
	})

	it('accepts an explicit production secret and preserves local defaults', () => {
		expect(
			runIsolated('src/libs/config.ts', {
				NODE_ENV: 'production',
				BETTER_AUTH_SECRET: 'test-only-explicit-secret-0123456789abcdef',
			}).exitCode,
		).toBe(0)
		expect(runIsolated('src/libs/config.ts', { NODE_ENV: 'development' }).exitCode).toBe(0)
	})

	it('checks the test migration target before connecting', () => {
		const result = runIsolated(['scripts/migrate.ts', 'test'], {
			NODE_ENV: 'test',
			TEST_DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:1/app',
		})
		expect(result.exitCode).not.toBe(0)
		expect(result.stderr.toString()).toContain('Refusing test database')
	})

	it('refuses unsafe test resets before connecting', () => {
		// Port 1 is deliberately unreachable: no failing regression can touch real data.
		for (const env of [
			{
				NODE_ENV: 'production',
				TEST_DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:1/app_test',
			},
			{ NODE_ENV: 'test', TEST_DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:1/app' },
			{
				NODE_ENV: 'test',
				TEST_DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:1/app_test',
				DATABASE_URL: 'postgresql://other:password@localhost:1/app_test',
			},
		]) {
			const result = runIsolated('test/setup.ts', env)
			expect(result.exitCode).not.toBe(0)
			expect(result.stderr.toString()).toContain('Refusing test database reset')
		}
	})
})

it('rejects missing production settings, invalid origins and invalid runtime bounds', () => {
	for (const [key, value] of Object.entries({
		DATABASE_URL: 'sqlite:dev',
		BETTER_AUTH_URL: 'https://example.com/path',
		ALLOWED_ORIGINS: 'http://app.example.com',
		WORKER_MODE: 'other',
		LOG_LEVEL: 'verbose',
		DB_POOL_MAX: '0',
		QUEUE_POOL_MAX: '-1',
		MAX_REQUEST_BODY_BYTES: '1.2',
		TRUSTED_PROXY_IPS: '*',
	})) {
		const result = runIsolated('src/libs/config.ts', { ...production, [key]: value })
		expect(result.exitCode, key).not.toBe(0)
		expect(result.stderr.toString()).toContain(key)
	}
	for (const key of ['DATABASE_URL', 'BETTER_AUTH_URL', 'ALLOWED_ORIGINS']) {
		expect(runIsolated('src/libs/config.ts', { ...production, [key]: '' }).exitCode, key).not.toBe(
			0,
		)
	}
})
it('refuses to set up a non-development environment', () => {
	const result = runIsolated('scripts/setup.ts', production)
	expect(result.exitCode).not.toBe(0)
	expect(result.stderr.toString()).toContain('local development')
})

it('rejects production migrations with no named database before opening a connection', () => {
	const result = runIsolated('scripts/migrate.ts', {
		NODE_ENV: 'production',
		DATABASE_URL: 'postgres://127.0.0.1:1/',
	})
	expect(result.exitCode).not.toBe(0)
	expect(result.stderr.toString()).toContain('DATABASE_URL must identify')
})

it('sets the SQL pool size and normalizes proxy IPs', () => {
	const result = runIsolated(
		[
			'-e',
			`
 import {sql} from './src/libs/db'
 import { config } from './src/libs/config'
 console.log(JSON.stringify([sql.options.max,config.TRUSTED_PROXY_IPS]))
 await sql.end()
 `,
		],
		{
			NODE_ENV: 'test',
			TEST_DATABASE_URL: 'postgres://127.0.0.1:1/app_test',
			DB_POOL_MAX: '4',
			TRUSTED_PROXY_IPS: '::ffff:192.0.2.1,2001:0db8::1',
		},
	)
	expect(result.exitCode).toBe(0)
	expect(JSON.parse(result.stdout.toString())).toEqual([4, ['192.0.2.1', '2001:db8::1']])
})

describe('local database ports', () => {
	const probe = (settings: Record<string, string>) =>
		runIsolated(
			[
				'-e',
				`import { config } from './src/libs/config'
				console.log([config.DATABASE_URL, config.TEST_DATABASE_URL].map(u => new URL(u).port).join(','))`,
			],
			{ NODE_ENV: 'test', ...settings },
		)

	it('uses Compose defaults and custom ports unless full URLs are supplied', () => {
		expect(probe({}).stdout.toString().trim()).toBe('5432,5433')
		const ports = { POSTGRES_PORT: '15432', POSTGRES_TEST_PORT: '15433' }
		expect(probe(ports).stdout.toString().trim()).toBe('15432,15433')
		const result = probe({
			...ports,
			DATABASE_URL: 'postgres://localhost:25432/app',
			TEST_DATABASE_URL: 'postgres://localhost:25433/app_test',
		})
		expect(result.stdout.toString().trim()).toBe('25432,25433')
	})

	it('rejects invalid local ports before connecting', () => {
		for (const value of ['0', '65536', '-1', '1.5', '5432/other', '5432?host=remote']) {
			for (const name of ['POSTGRES_PORT', 'POSTGRES_TEST_PORT']) {
				const result = probe({ [name]: value })
				expect(result.exitCode).not.toBe(0)
				expect(result.stderr.toString()).toContain(name)
			}
		}
	})
})

it('rejects invalid or overlapping Compose ports before setup starts Docker', () => {
	for (const settings of [
		{ PGWEB_PORT: '65536' },
		{ POSTGRES_TEST_PORT: '5432' },
		{ PGWEB_PORT: '5433' },
	]) {
		const result = runIsolated('scripts/setup.ts', {
			...settings,
			DATABASE_URL: 'postgres://127.0.0.1:1/app',
		})
		expect(result.exitCode).not.toBe(0)
		expect(result.stderr.toString()).toMatch(/PGWEB_PORT|distinct ports/)
	}
})

it('keeps local tool ports out of API configuration', () => {
	const result = runIsolated(
		[
			'-e',
			`import {config} from './src/libs/config'
	console.log(['POSTGRES_PORT','POSTGRES_TEST_PORT','PGWEB_PORT'].some(k=>k in config))`,
		],
		{ PGWEB_PORT: 'unused' },
	)
	expect(result.exitCode).toBe(0)
	expect(result.stdout.toString().trim()).toBe('false')
})

describe('shared configuration', () => {
	const probe = (settings: Record<string, string>) =>
		runIsolated(
			[
				'-e',
				`import { config } from './src/libs/config'
				import { dashboardConfig } from './scripts/dashboard'
				const dashboard = dashboardConfig()
				console.log(JSON.stringify([config.PORT, dashboard.DASHBOARD_PORT, new URL(dashboard.DASHBOARD_DATABASE_URL).port]))`,
			],
			settings,
		)

	it('uses the local database for the dashboard independently of the API URL', () => {
		const defaults = probe({})
		expect(defaults.exitCode).toBe(0)
		expect(JSON.parse(defaults.stdout.toString())).toEqual([3000, 8082, '5432'])
		const custom = probe({
			PORT: '3100',
			POSTGRES_PORT: '15432',
			DASHBOARD_PORT: '18082',
			DATABASE_URL: 'postgres://localhost:1/app',
		})
		expect(JSON.parse(custom.stdout.toString())).toEqual([3100, 18082, '15432'])
		const override = probe({ DASHBOARD_DATABASE_URL: 'postgres://localhost:25432/app' })
		expect(JSON.parse(override.stdout.toString()).at(-1)).toBe('25432')
	})

	it('rejects invalid dashboard ports and malformed database targets without exposing values', () => {
		for (const [key, value] of Object.entries({
			DASHBOARD_PORT: '65536',
			DASHBOARD_DATABASE_URL: 'https://private.invalid/db',
			DATABASE_URL: 'postgres://private.invalid',
			TEST_DATABASE_URL: 'invalid',
		})) {
			const result = probe({ [key]: value })
			expect(result.exitCode).not.toBe(0)
			expect(result.stderr.toString()).toContain(key)
			expect(result.stderr.toString()).not.toContain('private.invalid')
		}
	})
})

it('keeps production database tooling independent of API credentials and local port overrides', () => {
	const result = runIsolated(
		[
			'-e',
			`import { databaseConfig } from './src/libs/db/config'
			console.log(databaseConfig().QUEUE_POOL_MAX)`,
		],
		{ NODE_ENV: 'production', QUEUE_POOL_MAX: '7', POSTGRES_PORT: 'ignored' },
	)
	expect(result.exitCode).toBe(0)
	expect(result.stdout.toString().trim()).toBe('7')
})

it('loads dashboard settings without starting the server or requiring API credentials', () => {
	const result = runIsolated(
		[
			'-e',
			`import { dashboardConfig } from './scripts/dashboard'
		console.log(dashboardConfig().DASHBOARD_PORT)`,
		],
		{ NODE_ENV: 'production', DASHBOARD_PORT: '18082', DATABASE_URL: '' },
	)
	expect(result.exitCode).toBe(0)
	expect(result.stdout.toString().trim()).toBe('18082')
})
