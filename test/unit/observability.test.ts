import { describe, expect, it } from 'bun:test'
import { Elysia } from 'elysia'

import { ForbiddenError, NotFoundError } from '../../src/libs/errors'
import { requestLogger } from '../../src/plugins/logger'
import { securityHeaders } from '../../src/plugins/security-headers'

const app = new Elysia()
	.use(securityHeaders)
	.use(requestLogger)
	.get('/ok', () => ({ ok: true }))
	.get('/thrown', () => {
		throw new NotFoundError('the thing is missing')
	})
	.get('/returned', () => new ForbiddenError())
	.get('/crash', () => {
		throw new Error('database on fire')
	})

describe('request ID', () => {
	it('sets x-request-id on success responses', async () => {
		const response = await app.handle(new Request('http://localhost/ok'))

		expect(response.headers.get('x-request-id')).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
		)
	})

	it('sets x-request-id on error responses', async () => {
		const response = await app.handle(new Request('http://localhost/thrown'))

		expect(response.headers.get('x-request-id')).toBeTruthy()
	})
})

describe('security headers', () => {
	it('sets baseline headers on success responses', async () => {
		const response = await app.handle(new Request('http://localhost/ok'))

		expect(response.headers.get('x-content-type-options')).toBe('nosniff')
		expect(response.headers.get('x-frame-options')).toBe('DENY')
		expect(response.headers.get('referrer-policy')).toBe('no-referrer')
	})

	it('sets baseline headers on error responses', async () => {
		const response = await app.handle(new Request('http://localhost/thrown'))

		expect(response.headers.get('x-content-type-options')).toBe('nosniff')
	})
})

describe('error contract', () => {
	it('serves RFC 9457 problem+json with a machine code for thrown errors', async () => {
		const response = await app.handle(new Request('http://localhost/thrown'))
		const body = (await response.json()) as Record<string, unknown>

		expect(response.status).toBe(404)
		expect(response.headers.get('content-type')).toContain('application/problem+json')
		expect(body.code).toBe('NOT_FOUND')
		expect(body.detail).toBe('the thing is missing')
		expect(body.stack).toBeUndefined()
	})

	it('serves the same contract for returned errors', async () => {
		const response = await app.handle(new Request('http://localhost/returned'))
		const body = (await response.json()) as Record<string, unknown>

		expect(response.status).toBe(403)
		expect(body.code).toBe('FORBIDDEN')
	})

	it('hides internals of unexpected errors', async () => {
		const response = await app.handle(new Request('http://localhost/crash'))
		const body = (await response.json()) as Record<string, unknown>

		expect(response.status).toBe(500)
		expect(JSON.stringify(body)).not.toContain('database on fire')
	})

	it('keeps router-level errors on their real status', async () => {
		const response = await app.handle(new Request('http://localhost/no-such-route'))
		const body = (await response.json()) as Record<string, unknown>

		expect(response.status).toBe(404)
		expect(response.headers.get('content-type')).toContain('application/problem+json')
		expect(body.code).toBe('not-found')
		expect(response.headers.get('x-request-id')).toBeTruthy()
	})
})

it('logs route patterns and response status without private path values', () => {
	const result = Bun.spawnSync({
		cmd: [
			process.execPath,
			'--no-env-file',
			'-e',
			`
			import { Elysia } from 'elysia'
			import { requestLogger } from './src/plugins/logger'
			const api = new Elysia().use(requestLogger)
				.get('/health', () => 'ok')
				.get('/reset/:token', () => new Response(null, { status: 503 }))
			await api.handle(new Request('http://localhost/reset/private-value'))
			await api.handle(new Request('http://localhost/health'))
		`,
		],
		env: { NODE_ENV: 'development' },
	})
	expect(result.exitCode).toBe(0)
	const logs = result.stdout.toString()
	expect(logs).not.toContain('private-value')
	expect(
		logs
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line)),
	).toMatchObject([
		{ path: '/reset/:token', status: 503 },
		{ path: '/health', status: 200 },
	])
})
