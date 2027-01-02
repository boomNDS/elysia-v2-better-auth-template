import { desc } from 'drizzle-orm'
import { db } from '../../libs/db'
import { auditEvents } from '../../libs/db/table'
import { pageResult } from '../../libs/pagination'
import type { ListAuditEventsQuery } from './model'

export async function listAuditEvents({ page = 1, pageSize = 20 }: ListAuditEventsQuery) {
	const rows = await db
		.select({
			id: auditEvents.id,
			actorId: auditEvents.actorId,
			action: auditEvents.action,
			entityType: auditEvents.entityType,
			entityId: auditEvents.entityId,
			metadata: auditEvents.metadata,
			createdAt: auditEvents.createdAt,
		})
		.from(auditEvents)
		.orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
		.limit(pageSize + 1)
		.offset((page - 1) * pageSize)
	return pageResult(rows, page, pageSize)
}
