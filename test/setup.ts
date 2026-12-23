import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'
import { localDatabaseUrl, localTestDatabaseUrl } from '../src/libs/db/url'

import { migrateQueue } from '../src/libs/queue'

import { assertTestDatabase } from './database-safety'

const url = process.env.TEST_DATABASE_URL ?? localTestDatabaseUrl

assertTestDatabase(url, process.env.DATABASE_URL ?? localDatabaseUrl, process.env.NODE_ENV)

const sql = new SQL(url)

try {
	await sql`drop schema public cascade`
	await sql`drop schema if exists drizzle cascade`
	await sql`drop schema if exists pgboss cascade`
	await sql`create schema public`
	await migrate(drizzle({ client: sql }), { migrationsFolder: './drizzle' })
	await migrateQueue(url)
} catch (error) {
	throw new Error(
		`test database setup failed - is db-test running? (docker compose up -d db-test)\n${error}`,
	)
} finally {
	await sql.end()
}
