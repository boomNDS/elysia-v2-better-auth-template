import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { AuditEntityType } from '../../libs/audit/entity-type'

import { recordAuditEvent } from '../../libs/audit/service'
import { Role } from '../../libs/auth/role'
import { db } from '../../libs/db'
import { auditEvents, user } from '../../libs/db/table'
import { IdempotencyConflict, LastAdminError, NotFoundError } from '../../libs/errors'
import { pageResult } from '../../libs/pagination'
import { adminLock } from './admin'
import type { ListUsersQuery, SetRoleBody } from './model'

export async function listUsers({ page = 1, pageSize = 20 }: ListUsersQuery) {
	const rows = await db
		.select({ id: user.id, email: user.email, name: user.name, role: user.role })
		.from(user)
		.orderBy(asc(user.id))
		.limit(pageSize + 1)
		.offset((page - 1) * pageSize)
	return pageResult(rows, page, pageSize)
}

const setRoleAction = 'user.set-role'

export async function setUserRole(
	actor: { id: string },
	targetUserId: string,
	role: SetRoleBody['role'],
	key?: string,
) {
	const idempotencyHash = key
		? new Bun.CryptoHasher('sha256')
				.update(JSON.stringify([setRoleAction, actor.id, key]))
				.digest('hex')
		: undefined
	return db
		.transaction(async (tx) => {
			if (role !== Role.ADMIN) await tx.execute(adminLock)
			const [target] = await tx
				.select({ id: user.id, role: user.role })
				.from(user)
				.where(eq(user.id, targetUserId))
				.for('update')
			if (!target) return new NotFoundError('user not found')

			const inserted = await recordAuditEvent(
				{
					actorId: actor.id,
					idempotencyHash,
					action: setRoleAction,
					entityType: AuditEntityType.USER,
					entityId: targetUserId,
					metadata: { from: target.role, to: role },
				},
				tx,
			)

			if (!inserted && idempotencyHash) {
				const [prior] = await tx
					.select({ id: auditEvents.entityId, metadata: auditEvents.metadata })
					.from(auditEvents)
					.where(eq(auditEvents.idempotencyHash, idempotencyHash))
				if (prior?.id !== targetUserId || prior.metadata.to !== role)
					return new IdempotencyConflict('key already used for a different role change')
			} else {
				if (target.role === Role.ADMIN && role !== Role.ADMIN) {
					const [other] = await tx
						.select({ id: user.id })
						.from(user)
						.where(
							and(
								eq(user.role, Role.ADMIN),
								ne(user.id, target.id),
								eq(user.emailVerified, true),
								sql`${user.banned} is not true`,
							),
						)
						.limit(1)
					// Roll back the audit insert too. Replayed keys never reach this branch.
					if (!other) throw new LastAdminError('cannot demote the last active admin')
				}
				await tx.update(user).set({ role }).where(eq(user.id, targetUserId))
			}
			return { id: targetUserId, role }
		})
		.catch((error: unknown) => {
			if (error instanceof LastAdminError) return error
			throw error
		})
}
