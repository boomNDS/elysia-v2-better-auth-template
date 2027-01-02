import { eq, sql } from 'drizzle-orm'
import { AuditEntityType } from '../../libs/audit/entity-type'
import { recordAuditEvent } from '../../libs/audit/service'
import { Role } from '../../libs/auth/role'
import { db } from '../../libs/db'
import { user } from '../../libs/db/table'

// Serialize decisions about the first or last admin, including when no admin row exists.
export const adminLock = sql`select pg_advisory_xact_lock(hashtext('user.admin-membership'))`

export async function bootstrapAdmin(email: string) {
	await db.transaction(async (tx) => {
		await tx.execute(adminLock)
		const [existing] = await tx
			.select({ id: user.id })
			.from(user)
			.where(eq(user.role, Role.ADMIN))
			.limit(1)
		if (existing) throw new Error('An admin already exists')
		const [target] = await tx
			.select({
				id: user.id,
				role: user.role,
				emailVerified: user.emailVerified,
				banned: user.banned,
			})
			.from(user)
			.where(eq(user.email, email))
			.for('update')
		if (!target?.emailVerified || target.banned)
			throw new Error('Expected a verified, active account')
		await tx.update(user).set({ role: Role.ADMIN }).where(eq(user.id, target.id))
		await recordAuditEvent(
			{
				actorId: null,
				action: 'user.bootstrap-admin',
				entityType: AuditEntityType.USER,
				entityId: target.id,
				metadata: { from: target.role, to: Role.ADMIN },
			},
			tx,
		)
	})
}
