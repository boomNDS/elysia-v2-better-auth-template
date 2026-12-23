import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'

import { databaseConfig } from '../src/libs/db/config'
import { migrateQueue } from '../src/libs/queue'
import { assertTestDatabase } from './database-safety'

const config = databaseConfig()
const url = config.TEST_DATABASE_URL

assertTestDatabase(url, config.DATABASE_URL, process.env.NODE_ENV)

const sql = new SQL(url)

try {
	await sql`drop schema public cascade`
	await sql`drop schema if exists drizzle cascade`
	await sql`drop schema if exists pgboss cascade`
	await sql`create schema public`
	await migrate(drizzle({ client: sql }), { migrationsFolder: './drizzle' })
	await migrateQueue(url, config.QUEUE_POOL_MAX)
} catch (error) {
	throw new Error(
		`test database setup failed - is db-test running? (docker compose up -d db-test)\n${error}`,
	)
} finally {
	await sql.end()
}
