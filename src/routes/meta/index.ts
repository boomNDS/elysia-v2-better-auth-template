import { Elysia, status } from 'elysia'

import { limited } from '../../libs/openapi-details'
import { healthResponse, notReadyResponse, readyResponse } from './model'

type ReadinessChecks = {
	db: () => Promise<boolean>
}

export const metaRoutes = ({ db }: ReadinessChecks) =>
	new Elysia({ name: 'meta' })
		.get('/health', { detail: limited, response: { 200: healthResponse } }, () => ({
			status: 'ok',
		}))
		.get(
			'/ready',
			{ detail: limited, response: { 200: readyResponse, 503: notReadyResponse } },
			async () => {
				if (!(await db())) return status(503, { status: 'not_ready', checks: { db: 'error' } })
				return { status: 'ready', checks: { db: 'ok' } }
			},
		)
