import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'

import { env } from '../env'
import * as schema from './table'

const url = env.NODE_ENV === 'test' ? env.TEST_DATABASE_URL : env.DATABASE_URL

export const sql = new SQL(url, { max: env.DB_POOL_MAX })

export const db = drizzle({ client: sql, schema })

export async function isDatabaseUp(): Promise<boolean> {
	try {
		await sql`select 1`
		return true
	} catch {
		return false
	}
}
