import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'

import { localDatabaseUrl, localTestDatabaseUrl, requireDatabaseUrl } from '../src/libs/db/url'
import { migrateQueue } from '../src/libs/queue'

if (process.env.NODE_ENV === 'production') requireDatabaseUrl(process.env.DATABASE_URL)

const application = process.env.DATABASE_URL ?? localDatabaseUrl
const isTest = process.argv[2] === 'test'
const url = isTest ? (process.env.TEST_DATABASE_URL ?? localTestDatabaseUrl) : application

if (isTest) {
	const { assertTestDatabase } = await import('../test/database-safety')
	assertTestDatabase(url, application, process.env.NODE_ENV)
}

const sql = new SQL(url)

await migrate(drizzle({ client: sql }), { migrationsFolder: './drizzle' })
await sql.end()
await migrateQueue(url)

console.log(`migrations applied to ${isTest ? 'test' : 'application'} database`)
