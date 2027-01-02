import { expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { config } from '../../src/libs/config'
import { db } from '../../src/libs/db'
import { user } from '../../src/libs/db/table'
import { assertTestDatabase } from '../database-safety'

it('seeds mixed-case addresses once and preserves existing roles', async () => {
	assertTestDatabase(config.TEST_DATABASE_URL, config.DATABASE_URL, config.NODE_ENV)
	const id = crypto.randomUUID()
	const admin = 'Admin-' + id + '@Example.com'
	const member = 'User-' + id + '@Example.com'
	const seed = (a: string, b: string) =>
		Bun.spawnSync({
			cmd: [process.execPath, '--no-env-file', 'scripts/seed.ts'],
			env: {
				NODE_ENV: 'development',
				DATABASE_URL: config.TEST_DATABASE_URL,
				LOG_LEVEL: 'error',
				SEED_ADMIN_EMAIL: a,
				SEED_USER_EMAIL: b,
			},
			stdout: 'ignore',
			stderr: 'ignore',
		}).exitCode
	const find = (address: string) =>
		db
			.select({ role: user.role, verified: user.emailVerified })
			.from(user)
			.where(eq(user.email, address.toLowerCase()))
	expect(seed(admin, member)).toBe(0)
	expect(await find(admin)).toEqual([{ role: 'admin', verified: true }])
	expect(await find(member)).toEqual([{ role: 'user', verified: true }])
	expect(seed(member, admin)).toBe(0)
	expect(await find(member)).toEqual([{ role: 'user', verified: true }])
	expect(await find(admin)).toEqual([{ role: 'admin', verified: true }])
})
