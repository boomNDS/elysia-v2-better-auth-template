import type { db } from '../db'
import { auditEvents } from '../db/table'
import type { AuditEntityType } from './entity-type'

export type AuditEventInput = {
	actorId: string | null
	action: string
	entityType: AuditEntityType
	entityId: string
	idempotencyHash?: string
	metadata?: Record<string, unknown>
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export async function recordAuditEvent(input: AuditEventInput, transaction: Transaction) {
	const [created] = await transaction
		.insert(auditEvents)
		.values({
			actorId: input.actorId,
			idempotencyHash: input.idempotencyHash,
			action: input.action,
			entityType: input.entityType,
			entityId: input.entityId,
			metadata: input.metadata ?? {},
		})
		.onConflictDoNothing({ target: auditEvents.idempotencyHash })
		.returning({ id: auditEvents.id })
	return !!created
}
