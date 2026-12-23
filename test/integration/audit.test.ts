import { describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { app } from '../../src/app'
import { AuditEntityType } from '../../src/libs/audit/entity-type'
import { db } from '../../src/libs/db'
import { auditEvents, user as userTable } from '../../src/libs/db/table'
import { sentMails } from '../../src/libs/mailer'

const IP = '10.6.0.6'
const password = 'correct-horse-battery-staple'

const request = (path: string, init?: RequestInit & { cookie?: string }) =>
	app.handle(
		new Request(`http://localhost${path}`, {
			...init,
			headers: {
				'x-forwarded-for': IP,
				...(init?.cookie ? { cookie: init.cookie } : {}),
				...init?.headers,
			},
		}),
	)

const postJson = (path: string, body: unknown, cookie?: string) =>
	request(path, {
		method: 'POST',
		cookie,
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	})

const signupVerifyLogin = async (email: string, makeAdmin = false) => {
	const signup = await postJson('/api/auth/sign-up/email', { name: email, email, password })
	expect(signup.status).toBe(200)

	const mail = sentMails.find((m) => m.to === email)
	const url = new URL(/https?:\/\/\S+/.exec(mail!.text)![0])
	await request(`${url.pathname}${url.search}`)

	if (makeAdmin) await db.update(userTable).set({ role: 'admin' }).where(eq(userTable.email, email))

	const login = await postJson('/api/auth/sign-in/email', { email, password })
	expect(login.status).toBe(200)
	return login.headers.get('set-cookie')!.split(';')[0]
}

describe('audit trail', () => {
	it('records admin mutations and serves them to admins only', async () => {
		const adminEmail = `audit-admin-${Date.now()}@example.com`
		const targetEmail = `audit-target-${Date.now()}@example.com`
		const adminCookie = await signupVerifyLogin(adminEmail, true)
		const targetCookie = await signupVerifyLogin(targetEmail)

		const anonymous = await request('/api/v1/audit-events')
		expect(anonymous.status).toBe(401)

		const forbidden = await request('/api/v1/audit-events', { cookie: targetCookie })
		expect(forbidden.status).toBe(403)

		const [target] = await db
			.select({ id: userTable.id })
			.from(userTable)
			.where(eq(userTable.email, targetEmail))

		const setRole = await request(`/api/v1/users/${target.id}/role`, {
			method: 'PATCH',
			cookie: adminCookie,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ role: 'admin' }),
		})
		expect(setRole.status).toBe(200)

		const list = await request('/api/v1/audit-events', { cookie: adminCookie })
		expect(list.status).toBe(200)
		const events = (await list.json()) as {
			actorId: string
			action: string
			entityType: string
			entityId: string
			metadata: Record<string, unknown>
		}[]
		const event = events.find((e) => e.action === 'user.set-role' && e.entityId === target.id)
		expect(event).toBeTruthy()
		expect(event!.entityType).toBe('user')
		expect(event!.metadata).toEqual({ from: 'user', to: 'admin' })

		const capped = await request('/api/v1/audit-events?pageSize=200', {
			cookie: adminCookie,
		})
		expect(capped.status).toBeGreaterThanOrEqual(400)
		expect(capped.status).toBeLessThan(500)

		const missing = await request('/api/v1/users/00000000-0000-0000-0000-000000000000/role', {
			method: 'PATCH',
			cookie: adminCookie,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ role: 'user' }),
		})
		expect(missing.status).toBe(404)
		expect(((await missing.json()) as Record<string, unknown>).code).toBe('NOT_FOUND')
	})
})

it('rejects audit writes without an explicit transaction', async () => {
	const { recordAuditEvent } = await import('../../src/libs/audit/service')
	// @ts-expect-error Audited writes must receive the caller's transaction.
	const write = recordAuditEvent({
		actorId: null,
		action: 'test',
		entityType: AuditEntityType.USER,
		entityId: 'missing-transaction',
	})
	await expect(write).rejects.toThrow()
})
