import { describe, expect, it } from 'bun:test'
import { app } from '../../src/app'
import { AuditEntityType } from '../../src/libs/audit/entity-type'
import { auditEvents } from '../../src/libs/db/table'
import { adminSession, verifiedSession } from './admin-session'

const request = (path: string, init?: RequestInit & { cookie?: string }) =>
	app.handle(
		new Request(`http://localhost${path}`, {
			...init,
			headers: {
				...(init?.cookie ? { cookie: init.cookie } : {}),
				...init?.headers,
			},
		}),
	)

describe('audit trail', () => {
	it('records admin mutations and serves them to admins only', async () => {
		const adminCookie = await adminSession()
		const target = await verifiedSession('user')

		const anonymous = await request('/api/v1/audit-events')
		expect(anonymous.status).toBe(401)

		const forbidden = await request('/api/v1/audit-events', { cookie: target.cookie })
		expect(forbidden.status).toBe(403)
		expect(await forbidden.json()).toMatchObject({ detail: 'audit read permission required' })

		const setRole = await request(`/api/v1/users/${target.id}/role`, {
			method: 'PATCH',
			cookie: adminCookie,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ role: 'admin' }),
		})
		expect(setRole.status).toBe(200)

		const list = await request('/api/v1/audit-events', { cookie: adminCookie })
		expect(list.status).toBe(200)
		const { data: events } = (await list.json()) as {
			data: {
				actorId: string
				action: string
				entityType: string
				entityId: string
				metadata: Record<string, unknown>
			}[]
		}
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
