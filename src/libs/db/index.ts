import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'
import { NodeEnv } from '../config'

import { config } from '../env'
import * as schema from './table'

const url = config.NODE_ENV === NodeEnv.TEST ? config.TEST_DATABASE_URL : config.DATABASE_URL

export const sql = new SQL(url, { max: config.DB_POOL_MAX })

export const db = drizzle({ client: sql, schema })

export async function isDatabaseUp(): Promise<boolean> {
	try {
		await sql`select 1`
		return true
	} catch {
		return false
	}
}
