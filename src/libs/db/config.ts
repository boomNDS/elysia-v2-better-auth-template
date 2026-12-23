import { Type } from 'typebox'
import { Value } from 'typebox/value'

import { readPort } from '../port'

const source = process.env
const PoolSize = Type.Integer({ minimum: 1, maximum: 100 })

function poolSize(name: string, fallback: number) {
	const max = Number(source[name] ?? fallback)
	if (!Value.Check(PoolSize, max)) throw new Error(`${name} must be an integer from 1 to 100`)
	return max
}

export const databasePoolSize = () => poolSize('DB_POOL_MAX', 10)

export function databaseUrl(name: string, value: string | undefined) {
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

// Local Compose overrides must not affect production connections.
const production = source.NODE_ENV === 'production'
const localPort = (name: string, fallback: number) =>
	production ? fallback : readPort(name, fallback)

export const postgresPort = () => localPort('POSTGRES_PORT', 5432)
export const testPort = () => localPort('POSTGRES_TEST_PORT', 5433)
export const pgwebPort = () => localPort('PGWEB_PORT', 8081)
export const localUrl = (port: number, host = 'localhost') =>
	`postgres://postgres:postgres@${host}:${port}/app`

export function databaseConfig() {
	const port = postgresPort()
	const test = testPort()
	return {
		POSTGRES_PORT: port,
		POSTGRES_TEST_PORT: test,
		QUEUE_POOL_MAX: poolSize('QUEUE_POOL_MAX', 3),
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
