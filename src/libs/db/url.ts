export function localPort(name: string, fallback: number) {
	const value = process.env[name]
	if (!value || process.env.NODE_ENV === 'production') return fallback
	if (!/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65535)
		throw new Error(`${name} must be a port from 1 to 65535`)
	return Number(value)
}

export const postgresPort = localPort('POSTGRES_PORT', 5432)
export const postgresTestPort = localPort('POSTGRES_TEST_PORT', 5433)

export const localDatabaseUrl = `postgres://postgres:postgres@localhost:${postgresPort}/app`
export const localTestDatabaseUrl = `postgres://postgres:postgres@localhost:${postgresTestPort}/app_test`

export function requireDatabaseUrl(value: string | undefined) {
	const url = URL.parse(value ?? '')
	if (
		!url ||
		!['postgres:', 'postgresql:'].includes(url.protocol) ||
		!url.hostname ||
		url.pathname.length < 2
	)
		throw new Error('DATABASE_URL must identify a PostgreSQL database')
}
