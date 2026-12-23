import { Elysia } from 'elysia'
import { NodeEnv } from '../libs/config'

import { config } from '../libs/env'

const headers: Record<string, string> = {
	'x-content-type-options': 'nosniff',
	'x-frame-options': 'DENY',
	'referrer-policy': 'no-referrer',
	'permissions-policy': 'camera=(), microphone=(), geolocation=()',
	'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
	'cross-origin-opener-policy': 'same-origin',
}

if (config.NODE_ENV === NodeEnv.PRODUCTION)
	headers['strict-transport-security'] = 'max-age=63072000; includeSubDomains'

export const securityHeaders = new Elysia({ name: 'security-headers' }).onRequest(
	({ set, request }) => {
		Object.assign(set.headers, headers)
		if (new URL(request.url).pathname === '/docs') {
			set.headers['content-security-policy'] = [
				"default-src 'none'",
				// Hash permits only Scalar's whitespace-only configuration script.
				"script-src https://cdn.jsdelivr.net 'sha256-TcUB1mzXiQO4GxpTRZ0EMpOXKMU3u+n/q1WrgVIcs1I='",
				"style-src 'unsafe-inline'",
				"connect-src 'self'",
				"img-src 'self' data:",
				"font-src 'self' data: https://fonts.scalar.com",
				"base-uri 'none'",
				"form-action 'self'",
				"frame-ancestors 'none'",
			].join('; ')
		}
	},
)
