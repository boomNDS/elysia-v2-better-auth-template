import type { Elysia } from 'elysia'
import { rateLimit } from 'elysia-rate-limit'

import { RateLimitedError } from '../libs/errors'
import { clientIpHeader } from '../libs/ip'
import { clientAddress } from './client-address'

const isAuthPath = (request: Request) => new URL(request.url).pathname.startsWith('/api/auth')

export const createRateLimiter = () => (app: Elysia) =>
	app
		.use(clientAddress)
		.use(
			rateLimit({
				duration: 60_000,
				max: 10,
				scoping: 'global',
				errorResponse: new RateLimitedError('too many attempts, try again later'),
				skip: (request) => !isAuthPath(request),
				generator: (request) => request.headers.get(clientIpHeader) ?? 'anonymous',
			}),
		)
		.use(
			rateLimit({
				duration: 60_000,
				max: 100,
				scoping: 'global',
				errorResponse: new RateLimitedError('too many requests'),
				skip: (request) => isAuthPath(request),
				generator: (request) => request.headers.get(clientIpHeader) ?? 'anonymous',
			}),
		)
