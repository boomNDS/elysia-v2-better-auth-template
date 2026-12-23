export const localTestDatabaseUrl = 'postgres://postgres:postgres@localhost:5433/app_test'
export const localDatabaseUrl = 'postgres://postgres:postgres@localhost:5432/app'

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
