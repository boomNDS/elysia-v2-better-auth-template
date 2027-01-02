import { describe, expect, it } from 'bun:test'
import { Elysia } from 'elysia'
import { AuditEntityType } from '../../src/libs/audit/entity-type'

import { db } from '../../src/libs/db'
import { auditEvents } from '../../src/libs/db/table'
import { authHandler } from '../../src/plugins/auth'
import { openApi } from '../../src/plugins/openapi'
import { auditRoutes } from '../../src/routes/audit'
import { metaRoutes } from '../../src/routes/meta'
import { userRoutes } from '../../src/routes/users'
import { adminSession } from './admin-session'

const api = new Elysia()
	.use(authHandler)
	.use(openApi())
	.use(metaRoutes({ db: async () => true }))
	.use(userRoutes)
	.use(auditRoutes)

describe('public API contracts', () => {
	it('publishes success schemas and expected errors for every application endpoint', async () => {
		const response = await api.handle(new Request('http://localhost/openapi.json'))
		const spec = (await response.json()) as {
			paths: Record<
				string,
				Record<
					string,
					{ responses: Record<string, { content?: Record<string, { schema?: unknown }> }> }
				>
			>
		}
		for (const [path, method] of [
			['/health', 'get'],
			['/ready', 'get'],
			['/api/v1/me', 'get'],
			['/api/v1/users', 'get'],
			['/api/v1/users/{id}/role', 'patch'],
			['/api/v1/audit-events', 'get'],
		]) {
			const errors = spec.paths[path][method].responses
			expect(errors['429']).toBeDefined()
			if (path.startsWith('/api/v1/') && !path.endsWith('/me')) expect(errors['422']).toBeDefined()
			if (method === 'patch') {
				expect(errors['404']).toBeDefined()
				expect(errors['409']).toBeDefined()
			}
			const schema = errors['200'].content?.['application/json']?.schema
			expect(schema).toBeDefined()
			if (path === '/api/v1/users' || path === '/api/v1/audit-events')
				expect(schema).toMatchObject({
					required: expect.arrayContaining(['data', 'pagination']),
					properties: {
						data: { type: 'array' },
						pagination: { required: expect.arrayContaining(['page', 'pageSize', 'hasNextPage']) },
					},
				})
		}
		expect(
			spec.paths['/ready'].get.responses['503'].content?.['application/json']?.schema,
		).toBeDefined()
	})

	it('returns stable audit pages, JSON dates, and validated integer pagination', async () => {
		const cookie = await adminSession()
		const get = (path: string) =>
			api.handle(new Request(`http://localhost${path}`, { headers: { cookie } }))
		const ids = [
			'00000000-0000-4000-8000-000000000001',
			'00000000-0000-4000-8000-000000000003',
			'00000000-0000-4000-8000-000000000002',
		]
		await db.insert(auditEvents).values(
			ids.map((id) => ({
				id,
				actorId: null,
				action: 'test',
				entityType: AuditEntityType.USER,
				entityId: 'test',
				metadata: { count: 2, nested: { enabled: true } },
				createdAt: new Date('2100-01-01T00:00:00.000Z'),
			})),
		)
		const first = await get('/api/v1/audit-events?pageSize=2')
		expect(first.status).toBe(200)
		const { data: page, pagination } = (await first.json()) as {
			data: { id: string; createdAt: string; metadata: unknown }[]
			pagination: unknown
		}
		expect(pagination).toEqual({ page: 1, pageSize: 2, hasNextPage: true })
		expect(page.map((row) => row.id)).toEqual([ids[1], ids[2]])
		expect(page[0].createdAt).toBe('2100-01-01T00:00:00.000Z')
		expect(page[0].metadata).toEqual({ count: 2, nested: { enabled: true } })
		const { data: next } = (await (await get('/api/v1/audit-events?page=2&pageSize=2')).json()) as {
			data: { id: string }[]
		}
		const empty = await get('/api/v1/audit-events?page=1000000&pageSize=2')
		expect(await empty.json()).toEqual({
			data: [],
			pagination: { page: 1000000, pageSize: 2, hasNextPage: false },
		})
		expect(next[0].id).toBe(ids[0])
		for (const query of ['page=1.5', 'pageSize=2.5', 'page=1000001', 'pageSize=101']) {
			expect((await get(`/api/v1/audit-events?${query}`)).status).toBe(422)
		}
		const me = (await (await get('/api/v1/me')).json()) as { user: Record<string, unknown> }
		expect(Object.keys(me.user).sort()).toEqual(['email', 'id', 'name', 'role'])
	})
})
