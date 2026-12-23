import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import type { AuditEntityType } from '../audit/entity-type'

export * from './auth-schema'

export const auditEvents = pgTable(
	'audit_events',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		idempotencyHash: text('idempotency_hash').unique(),
		actorId: text('actor_id'),
		action: text('action').notNull(),
		entityType: text('entity_type').$type<AuditEntityType>().notNull(),
		entityId: text('entity_id').notNull(),
		metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('audit_events_created_at_id_idx').on(table.createdAt.desc(), table.id.desc())],
)
