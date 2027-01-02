import { describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { Elysia } from 'elysia'

import { db, sql } from '../../src/libs/db'
import { auditEvents, user } from '../../src/libs/db/table'
import { authHandler } from '../../src/plugins/auth'
import { openApi } from '../../src/plugins/openapi'
import { createRateLimiter } from '../../src/plugins/rate-limit'
import { securityHeaders } from '../../src/plugins/security-headers'
import { userRoutes } from '../../src/routes/users'
import { setUserRole } from '../../src/routes/users/service'
import { adminSession } from './admin-session'

const api = new Elysia().use(authHandler).use(userRoutes)

const request = (path: string, cookie: string, body?: unknown) =>
	api.handle(
		new Request(`http://localhost${path}`, {
			method: body ? 'POST' : 'GET',
			headers: { cookie, 'content-type': 'application/json' },
			...(body ? { body: JSON.stringify(body) } : {}),
		}),
	)

describe('hardening', () => {
	it('does not let forwarded headers bypass either rate limit', async () => {
		for (const [path, max] of [
			['/api/auth/probe', 10],
			['/probe', 100],
		] as const) {
			const limited = new Elysia().use(createRateLimiter()).get(path, () => 'ok')
			let response: Response | undefined
			for (let i = 0; i <= max; i++) {
				response = await limited.handle(
					new Request(`http://localhost${path}`, {
						headers: { 'x-forwarded-for': `192.0.2.${i}`, 'x-real-ip': `192.0.2.${i}` },
					}),
				)
			}
			expect(response!.status).toBe(429)
		}
	})

	it('keeps separate connection addresses in separate buckets', async () => {
		const limited = new Elysia()
			.use(createRateLimiter())
			.get('/api/auth/probe', () => 'ok')
			.listen({ port: 0, hostname: '::' })
		try {
			const port = limited.server!.port
			for (let i = 0; i < 10; i++) {
				expect((await fetch(`http://127.0.0.1:${port}/api/auth/probe`)).status).toBe(200)
			}
			expect((await fetch(`http://127.0.0.1:${port}/api/auth/probe`)).status).toBe(429)
			expect((await fetch(`http://[::1]:${port}/api/auth/probe`)).status).toBe(200)
		} finally {
			await limited.stop()
		}
	})

	it('blocks alternate admin reads', async () => {
		const cookie = await adminSession()
		for (const path of ['get-user?id=target', 'list-users'])
			expect((await request('/api/auth/admin/' + path, cookie)).status).toBe(404)
		for (const path of ['list-user-sessions', 'has-permission'])
			expect((await request('/api/auth/admin/' + path, cookie, { userId: 'target' })).status).toBe(
				404,
			)
	})

	it('disables alternate admin mutations including all role-writing paths', async () => {
		const cookie = await adminSession()
		await db
			.insert(user)
			.values({ id: 'target', email: 'target@example.com', name: 'Target', role: 'user' })
		for (const [path, body] of [
			['set-role', { userId: 'target', role: 'admin' }],
			['update-user', { userId: 'target', data: { role: 'admin' } }],
			[
				'create-user',
				{
					name: 'Other',
					email: 'disabled@example.com',
					password: 'test-password-long-enough',
					role: 'admin',
				},
			],
			['ban-user', { userId: 'target' }],
			['unban-user', { userId: 'target' }],
			['remove-user', { userId: 'target' }],
			['set-user-password', { userId: 'target', newPassword: 'test-password-long-enough' }],
			['impersonate-user', { userId: 'target' }],
			['stop-impersonating', {}],
			['revoke-user-session', { sessionToken: 'target' }],
			['revoke-user-sessions', { userId: 'target' }],
		] as const) {
			expect((await request(`/api/auth/admin/${path}`, cookie, body)).status).toBe(404)
		}
	})

	it('paginates users in stable order and rejects invalid pagination', async () => {
		const cookie = await adminSession()
		await db.insert(user).values(
			Array.from({ length: 25 }, (_, i) => ({
				id: `page-${i.toString().padStart(2, '0')}`,
				email: `page-${i}@example.com`,
				name: 'Page',
			})),
		)
		const first = await request('/api/v1/users?pageSize=2', cookie)
		const second = await request('/api/v1/users?page=2&pageSize=2', cookie)
		const a = (await first.json()) as { data: { id: string }[] }
		const b = (await second.json()) as { data: { id: string }[] }
		expect(a).toMatchObject({ pagination: { page: 1, pageSize: 2, hasNextPage: true } })
		expect(b).toMatchObject({ pagination: { page: 2, pageSize: 2, hasNextPage: true } })
		expect(a.data).toHaveLength(2)
		expect(b.data).toHaveLength(2)
		expect(new Set([...a.data, ...b.data].map((u) => u.id)).size).toBe(4)
		const combined = (await (await request('/api/v1/users?pageSize=4', cookie)).json()) as {
			data: { id: string }[]
		}
		expect([...a.data, ...b.data]).toEqual(combined.data)
		const defaults = (await (await request('/api/v1/users', cookie)).json()) as {
			data: { id: string }[]
		}
		expect(defaults.data).toHaveLength(20)
		expect(defaults).toMatchObject({ pagination: { page: 1, pageSize: 20, hasNextPage: true } })
		const empty = await request('/api/v1/users?page=1000000', cookie)
		expect(await empty.json()).toEqual({
			data: [],
			pagination: { page: 1000000, pageSize: 20, hasNextPage: false },
		})
		for (const query of ['page=0', 'page=1.5', 'pageSize=101', 'pageSize=0', 'pageSize=2.5']) {
			const response = await request(`/api/v1/users?${query}`, cookie)
			expect(response.status).toBeGreaterThanOrEqual(400)
			expect(response.status).toBeLessThan(500)
		}
	})

	it('allows docs scripts without relaxing the API policy', async () => {
		const docs = new Elysia()
			.use(securityHeaders)
			.use(openApi())
			.get('/health', () => 'ok')
		const response = await docs.handle(new Request('http://localhost/docs'))
		const policy = response.headers.get('content-security-policy')!
		expect(policy).toContain('script-src')
		expect(policy).toContain('https://cdn.jsdelivr.net')
		expect(policy).toContain("connect-src 'self'")
		expect(policy).toContain('https://fonts.scalar.com')
		const html = await response.text()
		for (const script of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
			const hash = new Bun.CryptoHasher('sha256').update(script[1]).digest('base64')
			expect(policy).toContain(`'sha256-${hash}'`)
		}
		for (const path of ['/health', '/openapi.json', '/docs/other', '/openapi']) {
			const apiResponse = await docs.handle(new Request(`http://localhost${path}`))
			expect(apiResponse.headers.get('content-security-policy')).toBe(
				"default-src 'none'; frame-ancestors 'none'",
			)
		}
	})

	it('records the actual previous role when two changes contend for a row', async () => {
		const id = crypto.randomUUID()
		await db
			.insert(user)
			.values({ id, email: `${id}@example.com`, name: 'Concurrent', role: 'user' })
		let release!: () => void
		let locked!: () => void
		const gate = new Promise<void>((resolve) => {
			release = resolve
		})
		const ready = new Promise<void>((resolve) => {
			locked = resolve
		})
		const blocker = db.transaction(async (tx) => {
			await tx.select().from(user).where(eq(user.id, id)).for('update')
			locked()
			await gate
		})
		await ready
		const changes = Promise.all([
			setUserRole({ id }, id, 'admin'),
			setUserRole({ id }, id, 'admin'),
		])
		try {
			const deadline = Date.now() + 3000
			let waiting = 0
			while (Date.now() < deadline) {
				const rows =
					await sql`select count(*)::int as count from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query like '%"user"%'`
				waiting = rows[0].count
				if (waiting >= 2) break
				await Bun.sleep(10)
			}
			expect(waiting).toBeGreaterThanOrEqual(2)
		} finally {
			release()
			await blocker
			await changes
		}
		const events = await db.select().from(auditEvents).where(eq(auditEvents.entityId, id))
		expect(events).toHaveLength(2)
		expect(events.map((event) => event.metadata.from).sort()).toEqual(['admin', 'user'])
		expect(events.every((event) => event.metadata.to === 'admin')).toBe(true)
	})
})

it('deduplicates concurrent role changes per actor and rejects conflicting reuse', async () => {
	const cookie = await adminSession()
	const id = crypto.randomUUID()
	await db.insert(user).values({ id, email: id + '@example.com', name: 'Target', role: 'user' })
	const change = (role: string, key: string) =>
		api.handle(
			new Request('http://localhost/api/v1/users/' + id + '/role', {
				method: 'PATCH',
				headers: { cookie, 'content-type': 'application/json', 'idempotency-key': key },
				body: JSON.stringify({ role }),
			}),
		)
	const key = crypto.randomUUID()
	expect((await change('owner', key)).status).toBe(422)
	const responses = await Promise.all([change('admin', key), change('admin', key)])
	expect(responses.map((r) => r.status)).toEqual([200, 200])
	expect(await db.select().from(auditEvents).where(eq(auditEvents.entityId, id))).toHaveLength(1)
	expect((await change('user', key)).status).toBe(409)
	expect((await change('user', '')).status).toBe(422)
	expect((await change('user', crypto.randomUUID())).status).toBe(200)
	expect((await change('admin', key)).status).toBe(200)
	expect((await db.select().from(user).where(eq(user.id, id)))[0].role).toBe('user')
})
