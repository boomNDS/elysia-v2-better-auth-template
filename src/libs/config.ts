import { Type } from 'typebox'
import { Value } from 'typebox/value'
import { Role } from './auth/role'
import { normalizeIp } from './ip'

export const NodeEnv = {
	DEVELOPMENT: 'development',
	TEST: 'test',
	PRODUCTION: 'production',
} as const
export const WorkerMode = { SEPARATE: 'separate', EMBEDDED: 'embedded' } as const
export const LogLevel = { DEBUG: 'debug', INFO: 'info', WARN: 'warn', ERROR: 'error' } as const

const source = process.env
const Port = Type.Integer({ minimum: 1, maximum: 65535 })
const PoolSize = Type.Integer({ minimum: 1, maximum: 100 })

function readPort(name: string, fallback: number) {
	if (
		source.NODE_ENV === NodeEnv.PRODUCTION &&
		['POSTGRES_PORT', 'POSTGRES_TEST_PORT', 'PGWEB_PORT'].includes(name)
	)
		return fallback
	const value = source[name]
	if (value === undefined || (name !== 'PORT' && value === '')) return fallback
	const port = Number(value)
	if (!/^[1-9]\d*$/.test(value) || !Value.Check(Port, port))
		throw new Error(`${name} must be a port from 1 to 65535`)
	return port
}

function databaseUrl(name: string, value: string | undefined) {
	const url = value ? URL.parse(value) : null
	if (
		!value ||
		!url ||
		!['postgres:', 'postgresql:'].includes(url.protocol) ||
		!url.hostname ||
		url.pathname.length < 2
	)
		throw new Error(`${name} must identify a PostgreSQL database`)
	return value
}

const postgresPort = () => readPort('POSTGRES_PORT', 5432)
const testPort = () => readPort('POSTGRES_TEST_PORT', 5433)
const pgwebPort = () => readPort('PGWEB_PORT', 8081)
const localUrl = (port: number) => `postgres://postgres:postgres@localhost:${port}/app`

export function setupConfig() {
	if (source.NODE_ENV && source.NODE_ENV !== NodeEnv.DEVELOPMENT)
		throw new Error('Setup is for local development only')
	const port = postgresPort()
	if (new Set([port, testPort(), pgwebPort()]).size !== 3)
		throw new Error('Use distinct ports for POSTGRES_PORT, POSTGRES_TEST_PORT and PGWEB_PORT')
	const local = localUrl(port)
	const url = local.replace('localhost', '127.0.0.1')
	if (source.DATABASE_URL && ![url, local].includes(source.DATABASE_URL))
		throw new Error('Setup requires the local Compose database')
	return { POSTGRES_PORT: port, DATABASE_URL: url }
}

export function dashboardConfig() {
	return {
		DASHBOARD_PORT: readPort('DASHBOARD_PORT', 8082),
		DASHBOARD_DATABASE_URL: databaseUrl(
			'DASHBOARD_DATABASE_URL',
			source.DASHBOARD_DATABASE_URL || localUrl(postgresPort()).replace('localhost', '127.0.0.1'),
		),
	}
}

export function databaseConfig() {
	const production = source.NODE_ENV === NodeEnv.PRODUCTION
	const port = postgresPort()
	const test = testPort()
	const max = Number(source.QUEUE_POOL_MAX ?? 3)
	if (!Value.Check(PoolSize, max))
		throw new Error('QUEUE_POOL_MAX must be an integer from 1 to 100')
	return {
		POSTGRES_PORT: port,
		POSTGRES_TEST_PORT: test,
		QUEUE_POOL_MAX: max,
		DATABASE_URL: databaseUrl(
			'DATABASE_URL',
			source.DATABASE_URL ?? (production ? undefined : localUrl(port)),
		),
		TEST_DATABASE_URL: databaseUrl(
			'TEST_DATABASE_URL',
			source.TEST_DATABASE_URL ?? `postgres://postgres:postgres@localhost:${test}/app_test`,
		),
	}
}

export function seedConfig() {
	return [
		{
			email: source.SEED_ADMIN_EMAIL ?? 'admin@example.com',
			password: source.SEED_ADMIN_PASSWORD ?? 'admin-password-change-me',
			name: 'Admin',
			role: Role.ADMIN,
		},
		{
			email: source.SEED_USER_EMAIL ?? 'user@example.com',
			password: source.SEED_USER_PASSWORD ?? 'user-password-change-me',
			name: 'User',
			role: Role.USER,
		},
	] as const
}

export function resendConfig() {
	const apiKey = source.RESEND_API_KEY?.trim()
	const from = source.RESEND_FROM?.trim()
	if (!apiKey || !from) throw new Error('RESEND_API_KEY and RESEND_FROM are required in production')
	return { apiKey, from }
}

const AppSchema = Type.Object({
	NODE_ENV: Type.Enum(NodeEnv),
	WORKER_MODE: Type.Enum(WorkerMode),
	DB_POOL_MAX: PoolSize,
	MAX_REQUEST_BODY_BYTES: Type.Integer({ minimum: 1, maximum: 2147483647 }),
	TRUSTED_PROXY_IPS: Type.Array(Type.String()),
	PORT: Port,
	LOG_LEVEL: Type.Enum(LogLevel),
	BETTER_AUTH_SECRET: Type.String({ minLength: 32 }),
	BETTER_AUTH_URL: Type.String(),
	ALLOWED_ORIGINS: Type.Array(Type.String(), { minItems: 1 }),
})

const developmentSecret = 'dev-only-insecure-secret-change-me-0000000000'

function requireOrigin(name: string, value: string | undefined) {
	const url = value ? URL.parse(value) : null
	if (
		!url ||
		url.protocol !== 'https:' ||
		url.origin !== value ||
		url.hostname === 'localhost' ||
		url.hostname.endsWith('.localhost') ||
		url.hostname === '[::1]' ||
		url.hostname.startsWith('127.')
	) {
		throw new Error(`${name} must be a public HTTPS origin without a path`)
	}
}

export function loadConfig() {
	const configuredSecret = source.BETTER_AUTH_SECRET

	if (
		source.NODE_ENV === NodeEnv.PRODUCTION &&
		(!configuredSecret ||
			configuredSecret.trim().length < 32 ||
			configuredSecret.trim() === developmentSecret)
	) {
		throw new Error(
			'BETTER_AUTH_SECRET must be an explicit, non-development secret of at least 32 characters in production',
		)
	}

	if (source.NODE_ENV === NodeEnv.PRODUCTION) {
		requireOrigin('BETTER_AUTH_URL', source.BETTER_AUTH_URL)
		for (const origin of (source.ALLOWED_ORIGINS ?? '').split(','))
			requireOrigin('ALLOWED_ORIGINS', origin.trim())
	}

	const port = readPort('PORT', 3000)
	const raw = {
		...databaseConfig(),
		PGWEB_PORT: pgwebPort(),
		WORKER_MODE: source.WORKER_MODE ?? WorkerMode.SEPARATE,
		DB_POOL_MAX: Number(source.DB_POOL_MAX ?? 10),
		MAX_REQUEST_BODY_BYTES: Number(source.MAX_REQUEST_BODY_BYTES ?? 1048576),
		TRUSTED_PROXY_IPS: source.TRUSTED_PROXY_IPS?.trim()
			? source.TRUSTED_PROXY_IPS.split(',').map((ip) => normalizeIp(ip.trim()))
			: [],
		NODE_ENV: source.NODE_ENV ?? NodeEnv.DEVELOPMENT,
		PORT: port,
		LOG_LEVEL: source.LOG_LEVEL ?? LogLevel.INFO,
		BETTER_AUTH_SECRET: configuredSecret ?? developmentSecret,
		BETTER_AUTH_URL: source.BETTER_AUTH_URL ?? `http://localhost:${port}`,
		ALLOWED_ORIGINS: (source.ALLOWED_ORIGINS ?? 'http://localhost:3000')
			.split(',')
			.map((origin) => origin.trim())
			.filter(Boolean),
	}

	if (!Value.Check(AppSchema, raw)) {
		const problems = [...Value.Errors(AppSchema, raw)]
			.map((error) => `  - ${error.instancePath}: ${error.message}`)
			.join('\n')
		throw new Error(`Invalid environment configuration:\n${problems}`)
	}

	return raw
}
