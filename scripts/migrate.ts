import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'

import { databaseConfig } from '../src/libs/db/config'
import { migrateQueue } from '../src/libs/queue'

const config = databaseConfig()
const isTest = process.argv[2] === 'test'
const url = isTest ? config.TEST_DATABASE_URL : config.DATABASE_URL

if (isTest) {
	const { assertTestDatabase } = await import('../test/database-safety')
	assertTestDatabase(url, config.DATABASE_URL, process.env.NODE_ENV)
}

const sql = new SQL(url)

await migrate(drizzle({ client: sql }), { migrationsFolder: './drizzle' })
await sql.end()
await migrateQueue(url, config.QUEUE_POOL_MAX)

console.log(`migrations applied to ${isTest ? 'test' : 'application'} database`)
