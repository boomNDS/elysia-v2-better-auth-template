import { type Static, Type } from 'typebox'
import { Value } from 'typebox/value'

import { localDatabaseUrl, localTestDatabaseUrl, requireDatabaseUrl } from './db/url'
import { normalizeIp } from './ip'

const EnvSchema = Type.Object({
	NODE_ENV: Type.Union([
		Type.Literal('development'),
		Type.Literal('test'),
		Type.Literal('production'),
	]),
	WORKER_MODE: Type.Union([Type.Literal('embedded'), Type.Literal('separate')]),
	DB_POOL_MAX: Type.Integer({ minimum: 1, maximum: 100 }),
	QUEUE_POOL_MAX: Type.Integer({ minimum: 1, maximum: 100 }),
	MAX_REQUEST_BODY_BYTES: Type.Integer({ minimum: 1, maximum: 2147483647 }),
	TRUSTED_PROXY_IPS: Type.Array(Type.String()),
	PORT: Type.Integer({ minimum: 1, maximum: 65535 }),
	LOG_LEVEL: Type.Union([
		Type.Literal('debug'),
		Type.Literal('info'),
		Type.Literal('warn'),
		Type.Literal('error'),
	]),
	DATABASE_URL: Type.String(),
	TEST_DATABASE_URL: Type.String(),
	BETTER_AUTH_SECRET: Type.String({ minLength: 32 }),
	BETTER_AUTH_URL: Type.String(),
	ALLOWED_ORIGINS: Type.Array(Type.String(), { minItems: 1 }),
})

export type Env = Static<typeof EnvSchema>

const developmentSecret = 'dev-only-insecure-secret-change-me-0000000000'
const configuredSecret = process.env.BETTER_AUTH_SECRET

if (
	process.env.NODE_ENV === 'production' &&
	(!configuredSecret ||
		configuredSecret.trim().length < 32 ||
		configuredSecret.trim() === developmentSecret)
) {
	throw new Error(
		'BETTER_AUTH_SECRET must be an explicit, non-development secret of at least 32 characters in production',
	)
}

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
if (process.env.NODE_ENV === 'production') {
	requireDatabaseUrl(process.env.DATABASE_URL)
	requireOrigin('BETTER_AUTH_URL', process.env.BETTER_AUTH_URL)
	for (const origin of (process.env.ALLOWED_ORIGINS ?? '').split(','))
		requireOrigin('ALLOWED_ORIGINS', origin.trim())
}

const raw = {
	WORKER_MODE: process.env.WORKER_MODE ?? 'separate',
	DB_POOL_MAX: Number(process.env.DB_POOL_MAX ?? 10),
	QUEUE_POOL_MAX: Number(process.env.QUEUE_POOL_MAX ?? 3),
	MAX_REQUEST_BODY_BYTES: Number(process.env.MAX_REQUEST_BODY_BYTES ?? 1048576),
	TRUSTED_PROXY_IPS: process.env.TRUSTED_PROXY_IPS?.trim()
		? process.env.TRUSTED_PROXY_IPS.split(',').map((ip) => normalizeIp(ip.trim()))
		: [],
	NODE_ENV: process.env.NODE_ENV ?? 'development',
	PORT: Number(process.env.PORT ?? 3000),
	LOG_LEVEL: process.env.LOG_LEVEL ?? 'info',
	DATABASE_URL: process.env.DATABASE_URL ?? localDatabaseUrl,
	TEST_DATABASE_URL: process.env.TEST_DATABASE_URL ?? localTestDatabaseUrl,
	BETTER_AUTH_SECRET: configuredSecret ?? developmentSecret,
	BETTER_AUTH_URL:
		process.env.BETTER_AUTH_URL ?? `http://localhost:${Number(process.env.PORT ?? 3000)}`,
	ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000')
		.split(',')
		.map((origin) => origin.trim())
		.filter(Boolean),
}

if (!Value.Check(EnvSchema, raw)) {
	const problems = [...Value.Errors(EnvSchema, raw)]
		.map((error) => `  - ${error.instancePath}: ${error.message}`)
		.join('\n')
	throw new Error(`Invalid environment configuration:\n${problems}`)
}

export const env: Env = raw
