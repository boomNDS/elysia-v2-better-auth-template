import { count, eq } from 'drizzle-orm'
import type { PgBoss } from 'pg-boss'
import type { db } from '../src/libs/db'
import { auditEvents } from '../src/libs/db/table'

export const auditCountQueue = 'example-audit-count'

// Run once with the migration client, before producers or workers start.
export async function installAuditCount(boss: PgBoss) {
	await boss.createQueue(auditCountQueue, { retryLimit: 2, retryDelay: 5 })
}

export async function enqueueAuditCount(boss: PgBoss, action: string) {
	const id = await boss.send(auditCountQueue, { action })
	if (!id) throw new Error('Could not queue audit count')
	return id
}

export async function workAuditCount(boss: PgBoss, database: typeof db) {
	return boss.work<{ action: string }>(
		auditCountQueue,
		{ pollingIntervalSeconds: 1 },
		async ([job]) => {
			const [result] = await database
				.select({ count: count() })
				.from(auditEvents)
				.where(eq(auditEvents.action, job.data.action))
			return result
		},
	)
}
