import { t, type UnwrapSchema } from 'elysia'

import { paginationQuery, paginationResponse } from '../../libs/pagination'

export const listAuditEventsQuery = paginationQuery

export type ListAuditEventsQuery = UnwrapSchema<typeof listAuditEventsQuery>

export const listAuditEventsResponse = t.Object({
	pagination: paginationResponse,
	data: t.Array(
		t.Object({
			id: t.String({ format: 'uuid' }),
			actorId: t.Union([t.String(), t.Null()]),
			action: t.String(),
			entityType: t.String(),
			entityId: t.String(),
			metadata: t.Record(t.String(), t.Unknown()),
			createdAt: t.String({ format: 'date-time' }),
		}),
	),
})
