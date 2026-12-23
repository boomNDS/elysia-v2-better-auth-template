import { describe, expect, it } from 'bun:test'
import { Elysia } from 'elysia'

import { metaRoutes } from '../../src/routes/meta'

const appWithDb = (dbUp: boolean) =>
	new Elysia().use(metaRoutes({ db: () => Promise.resolve(dbUp) }))

describe('meta routes', () => {
	it('GET /health returns ok regardless of dependencies', async () => {
		const response = await appWithDb(false).handle(new Request('http://localhost/health'))

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual({ status: 'ok' })
	})

	it('GET /ready reports ready when the database is up', async () => {
		const response = await appWithDb(true).handle(new Request('http://localhost/ready'))

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual({ status: 'ready', checks: { db: 'ok' } })
	})

	it('GET /ready returns 503 when the database is down', async () => {
		const response = await appWithDb(false).handle(new Request('http://localhost/ready'))

		expect(response.status).toBe(503)
		expect(await response.json()).toEqual({ status: 'not_ready', checks: { db: 'error' } })
	})
})
