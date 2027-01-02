import { expect, it } from 'bun:test'
import { eq, inArray } from 'drizzle-orm'
import { app } from '../../src/app'
import { config } from '../../src/libs/config'
import { db } from '../../src/libs/db'
import { auditEvents, user } from '../../src/libs/db/table'
import { assertTestDatabase } from '../database-safety'
import { adminSession } from './admin-session'

// Other suites create admins in this same disposable database.
async function withoutAdmins(run: () => Promise<void>) {
	assertTestDatabase(config.TEST_DATABASE_URL, config.DATABASE_URL, config.NODE_ENV)
	const previous = await db
		.update(user)
		.set({ role: 'user' })
		.where(eq(user.role, 'admin'))
		.returning({ id: user.id })
	try {
		await run()
	} finally {
		if (previous.length)
			await db
				.update(user)
				.set({ role: 'admin' })
				.where(
					inArray(
						user.id,
						previous.map((u) => u.id),
					),
				)
	}
}

it('bootstraps exactly one verified admin with an audit event', () =>
	withoutAdmins(async () => {
		const candidates = [true, true, false, true].map((emailVerified, index) => {
			const id = crypto.randomUUID()
			return {
				id,
				email: id + '@example.com',
				name: 'Candidate',
				banned: index === 3,
				emailVerified,
				role: 'user' as const,
			}
		})
		await db.insert(user).values(candidates)
		const promote = (email: string) =>
			Bun.spawn([process.execPath, '--no-env-file', 'scripts/admin-promote.ts', '--email', email], {
				env: {
					NODE_ENV: 'test',
					TEST_DATABASE_URL: config.TEST_DATABASE_URL,
					DATABASE_URL: config.DATABASE_URL,
				},
				stdout: 'ignore',
				stderr: 'ignore',
			}).exited
		expect(await promote(candidates[2].email)).toBe(1)
		expect(await promote(candidates[3].email)).toBe(1)
		expect(await promote('missing@example.com')).toBe(1)
		expect((await Promise.all(candidates.slice(0, 2).map((u) => promote(u.email)))).sort()).toEqual(
			[0, 1],
		)
		const admins = await db.select({ id: user.id }).from(user).where(eq(user.role, 'admin'))
		expect(admins).toHaveLength(1)
		const events = await db
			.select()
			.from(auditEvents)
			.where(
				inArray(
					auditEvents.entityId,
					candidates.map((u) => u.id),
				),
			)
		expect(events).toHaveLength(1)
		expect(events[0]).toMatchObject({
			entityId: admins[0].id,
			actorId: null,
			action: 'user.bootstrap-admin',
			metadata: { from: 'user', to: 'admin' },
		})
	}))

it('keeps one admin under simultaneous demotions and rolls back rejected audits', () =>
	withoutAdmins(async () => {
		const sessions = await Promise.all([adminSession(), adminSession()])
		const admins = await Promise.all(
			sessions.map(async (cookie) => {
				const response = await app.handle(
					new Request('http://localhost/api/v1/me', { headers: { cookie } }),
				)
				return ((await response.json()) as { user: { id: string } }).user
			}),
		)
		const demote = (id: string, cookie: string) =>
			app.handle(
				new Request('http://localhost/api/v1/users/' + id + '/role', {
					method: 'PATCH',
					headers: { cookie, 'content-type': 'application/json' },
					body: JSON.stringify({ role: 'user' }),
				}),
			)
		const results = await Promise.all(admins.map((a, i) => demote(a.id, sessions[i])))
		expect(results.map((r) => r.status).sort()).toEqual([200, 409])
		expect(await results.find((r) => r.status === 409)!.json()).toMatchObject({
			code: 'LAST_ADMIN',
		})
		expect(await db.select().from(user).where(eq(user.role, 'admin'))).toHaveLength(1)
		expect(
			await db
				.select()
				.from(auditEvents)
				.where(
					inArray(
						auditEvents.entityId,
						admins.map((a) => a.id),
					),
				),
		).toHaveLength(1)
	}))
