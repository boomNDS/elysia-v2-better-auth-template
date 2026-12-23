import { Elysia } from 'elysia'

import { adminOnly } from '../../libs/openapi-details'
import { authGuard, requireAdmin } from '../../plugins/auth'
import { listAuditEventsQuery, listAuditEventsResponse } from './model'
import { listAuditEvents } from './service'

export const auditRoutes = new Elysia({ name: 'audit', prefix: '/api/v1' }).use(authGuard).get(
	'/audit-events',
	{
		beforeHandle: requireAdmin,
		query: listAuditEventsQuery,
		response: { 200: listAuditEventsResponse },
		detail: adminOnly,
	},
	async ({ query }) => {
		const events = await listAuditEvents(query)
		return events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() }))
	},
)
