import { expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { Elysia } from 'elysia'
import { projectRoutes } from '../../examples/projects'
import { config } from '../../src/libs/config'
import { db, sql } from '../../src/libs/db'
import { auditEvents } from '../../src/libs/db/table'
import { openApi } from '../../src/plugins/openapi'
import { assertTestDatabase } from '../database-safety'
import { verifiedSession } from './admin-session'

it('restricts projects to their owner, paginates and audits successful writes', async () => {
	assertTestDatabase(config.TEST_DATABASE_URL, config.DATABASE_URL, config.NODE_ENV)
	await sql.file('examples/projects/projects.sql').simple()
	const api = new Elysia().use(openApi()).use(projectRoutes)
	const owner = await verifiedSession('user')
	const other = await verifiedSession('admin')
	const request = (method: string, path: string, cookie?: string, body?: unknown) =>
		api.handle(
			new Request('http://localhost/api/v1/projects' + path, {
				method,
				headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' },
				body: JSON.stringify(body),
			}),
		)
	expect((await request('GET', '')).status).toBe(401)
	expect((await request('POST', '', owner.cookie, { name: '  ' })).status).toBe(422)
	expect((await request('GET', '?pageSize=101', owner.cookie)).status).toBe(422)
	expect((await request('GET', '/invalid', owner.cookie)).status).toBe(422)
	for (const method of ['POST', 'PATCH', 'DELETE']) {
		const path = method === 'POST' ? '' : '/' + crypto.randomUUID()
		expect(
			(await request(method, path, undefined, method === 'DELETE' ? undefined : { name: 'First' }))
				.status,
		).toBe(401)
	}
	const created = await request('POST', '', owner.cookie, { name: 'First' })
	expect(created.status).toBe(201)
	const project = (await created.json()) as { id: string; name: string }
	expect(project).toEqual({ id: expect.any(String), name: 'First' })
	const path = '/' + project.id
	for (const method of ['GET', 'PATCH', 'DELETE']) {
		const body = method === 'PATCH' ? { name: 'Changed' } : undefined
		expect((await request(method, path, other.cookie, body)).status).toBe(404)
	}
	expect(await (await request('GET', '', other.cookie)).json()).toEqual({
		data: [],
		pagination: { page: 1, pageSize: 20, hasNextPage: false },
	})
	expect(await (await request('GET', path, owner.cookie)).json()).toEqual(project)
	expect((await request('POST', '', owner.cookie, { name: 'Second' })).status).toBe(201)
	const page = (await (await request('GET', '?pageSize=1', owner.cookie)).json()) as {
		data: unknown[]
	}
	expect(page.data).toHaveLength(1)
	expect(page).toMatchObject({ pagination: { page: 1, pageSize: 1, hasNextPage: true } })
	const updated = await request('PATCH', path, owner.cookie, { name: 'Updated' })
	expect(await updated.json()).toEqual({ id: project.id, name: 'Updated' })
	expect(await (await request('DELETE', path, owner.cookie)).json()).toEqual({ id: project.id })
	expect((await request('GET', path, owner.cookie)).status).toBe(404)
	const events = await db.select().from(auditEvents).where(eq(auditEvents.entityId, project.id))
	expect(events.map((e) => e.action).sort()).toEqual([
		'project.create',
		'project.delete',
		'project.update',
	])
	expect(events.every((e) => e.actorId === owner.id && e.entityType === 'project')).toBe(true)
	const spec = await (await api.handle(new Request('http://localhost/openapi.json'))).json()
	expect(spec).toMatchObject({
		paths: {
			'/api/v1/projects': {
				post: { responses: { 201: expect.anything(), 401: expect.anything() } },
			},
			'/api/v1/projects/{id}': { patch: { responses: { 404: expect.anything() } } },
		},
	})
})
