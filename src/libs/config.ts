import { Type } from 'typebox'
import { Value } from 'typebox/value'
import { databaseConfig, databasePoolSize, pgwebPort } from './db/config'
import { normalizeIp } from './ip'
import { readPort } from './port'

export const NodeEnv = {
	DEVELOPMENT: 'development',
	TEST: 'test',
	PRODUCTION: 'production',
} as const
export const WorkerMode = { SEPARATE: 'separate', EMBEDDED: 'embedded' } as const
export const LogLevel = { DEBUG: 'debug', INFO: 'info', WARN: 'warn', ERROR: 'error' } as const

const source = process.env
const AppSchema = Type.Object({
	NODE_ENV: Type.Enum(NodeEnv),
	WORKER_MODE: Type.Enum(WorkerMode),
	MAX_REQUEST_BODY_BYTES: Type.Integer({ minimum: 1, maximum: 2147483647 }),
	TRUSTED_PROXY_IPS: Type.Array(Type.String()),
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

function loadConfig() {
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
		DB_POOL_MAX: databasePoolSize(),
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

export const config = loadConfig()
