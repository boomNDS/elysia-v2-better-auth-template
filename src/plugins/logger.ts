import { Elysia, HTTPError } from 'elysia'

import { logger } from '../libs/logger'

export const requestLogger = new Elysia({ name: 'request-logger' })
	.onRequest(({ set }) => {
		set.headers['x-request-id'] = crypto.randomUUID()
	})
	.derive('plugin', ({ set }) => ({
		requestId: set.headers['x-request-id'] as string,
		requestStartedAt: performance.now(),
	}))
	.onError('plugin', ({ error, set }) => {
		const isKnownHttpError =
			error instanceof HTTPError ||
			(typeof error === 'object' && error !== null && 'status' in error && 'code' in error)
		if (isKnownHttpError) return

		logger.error({ requestId: set.headers['x-request-id'], err: error }, 'unhandled error')
		set.status = 500
		set.headers['content-type'] = 'application/problem+json'
		return {
			type: 'internal-server-error',
			code: 'INTERNAL_ERROR',
			title: 'Internal Server Error',
			status: 500,
		}
	})
	.onAfterResponse(
		'plugin',
		({ request, path, route, responseValue, set, requestId, requestStartedAt }) => {
			const status =
				responseValue instanceof Response ? responseValue.status : Number(set.status ?? 200)
			const durationMs =
				typeof requestStartedAt === 'number'
					? Math.round((performance.now() - requestStartedAt) * 100) / 100
					: undefined
			const fields = {
				requestId: requestId ?? set.headers['x-request-id'],
				method: request.method,
				path: route ?? path,
				status,
				durationMs,
			}

			if (status >= 500) logger.error(fields, 'request')
			else if (status >= 400) logger.warn(fields, 'request')
			else logger.info(fields, 'request')
		},
	)
