import { describe, expect, it } from 'bun:test'
import { treaty } from '@elysia/eden'

import { app } from '../../src/app'

const api = treaty(app)

describe('eden treaty (typed client)', () => {
	it('types the health endpoint end-to-end', async () => {
		const { data, error, status } = await api.health.get()

		expect(status).toBe(200)
		expect(error).toBeNull()
		expect(data).toEqual({ status: 'ok' })
	})

	it('types error responses with their status', async () => {
		const { data, error, status } = await api.api.v1.me.get()

		expect(status).toBe(401)
		expect(data).toBeNull()
		expect(error?.value).toMatchObject({ code: 'UNAUTHORIZED' })
	})
})
