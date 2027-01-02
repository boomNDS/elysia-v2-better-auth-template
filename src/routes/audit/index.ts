import { Elysia } from 'elysia'

import { auditRead } from '../../libs/openapi-details'
import { authGuard, requireAuditRead } from '../../plugins/auth'
import { listAuditEventsQuery, listAuditEventsResponse } from './model'
import { listAuditEvents } from './service'

export const auditRoutes = new Elysia({ name: 'audit', prefix: '/api/v1' }).use(authGuard).get(
	'/audit-events',
	{
		beforeHandle: requireAuditRead,
		query: listAuditEventsQuery,
		response: { 200: listAuditEventsResponse },
		detail: auditRead,
	},
	async ({ query }) => {
		const { data, pagination } = await listAuditEvents(query)
		return {
			data: data.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
			pagination,
		}
	},
)
