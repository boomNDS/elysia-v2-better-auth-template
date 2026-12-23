import { describe, expect, it } from 'bun:test'
import { Elysia } from 'elysia'

import { name, version } from '../../package.json'
import { app } from '../../src/app'
import { authHandler } from '../../src/plugins/auth'
import { createRateLimiter } from '../../src/plugins/rate-limit'

describe('rate limit', () => {
	it('returns RATE_LIMITED after the auth tier limit', async () => {
		const testApp = new Elysia().use(createRateLimiter()).use(authHandler)

		let last: Response | undefined
		for (let i = 0; i < 11; i++) {
			last = await testApp.handle(
				new Request('http://localhost/api/auth/sign-in/email', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: '{}',
				}),
			)
		}

		expect(last!.status).toBe(429)
		const body = (await last!.json()) as Record<string, unknown>
		expect(body.code).toBe('RATE_LIMITED')
	})

	it('allows normal traffic under the global limit', async () => {
		const testApp = new Elysia().use(createRateLimiter()).get('/ping', () => 'pong')

		for (let i = 0; i < 20; i++) {
			const response = await testApp.handle(new Request('http://localhost/ping'))
			expect(response.status).toBe(200)
		}
	})
})

describe('cors', () => {
	it('allows an allowlisted origin with credentials', async () => {
		const response = await app.handle(
			new Request('http://localhost/health', {
				headers: { origin: 'http://localhost:3000' },
			}),
		)

		expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:3000')
		expect(response.headers.get('access-control-allow-credentials')).toBe('true')
	})

	it('does not allow other origins', async () => {
		const response = await app.handle(
			new Request('http://localhost/health', {
				headers: { origin: 'https://evil.example' },
			}),
		)

		expect(response.headers.get('access-control-allow-origin')).toBeNull()
	})

	it('answers preflight on auth endpoints', async () => {
		const response = await app.handle(
			new Request('http://localhost/api/auth/sign-in/email', {
				method: 'OPTIONS',
				headers: {
					origin: 'http://localhost:3000',
					'access-control-request-method': 'POST',
				},
			}),
		)

		expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:3000')
	})
})

describe('openapi', () => {
	it('serves the spec with protected routes documented', async () => {
		const response = await app.handle(new Request('http://localhost/openapi.json'))
		expect(response.status).toBe(200)

		const spec = (await response.json()) as Record<string, any>
		expect(spec.info).toMatchObject({ title: name, version })
		expect(spec.paths['/api/v1/me'].get.security).toEqual([{ sessionCookie: [] }])
		expect(spec.paths['/api/v1/me'].get.responses['401']).toBeTruthy()
		expect(spec.paths['/api/v1/users'].get.responses['403']).toBeTruthy()
	})

	it('serves the docs UI', async () => {
		const response = await app.handle(new Request('http://localhost/docs'))
		expect(response.status).toBe(200)
		expect(response.headers.get('content-type')).toContain('text/html')
		expect(await response.text()).toContain('openapi.json')
	})
})
