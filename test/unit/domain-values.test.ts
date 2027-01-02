import { expect, expectTypeOf, it } from 'bun:test'
import { Value } from 'typebox/value'

import type { AuditEventInput } from '../../src/libs/audit/service'
import { roles } from '../../src/libs/auth/permissions'
import type { auditEvents, user } from '../../src/libs/db/table'
import { type SetRoleBody, setRoleBody } from '../../src/routes/users/model'

it('keeps role validation, permissions and database writes aligned', () => {
	expectTypeOf<typeof user.$inferInsert.role>().toEqualTypeOf<
		SetRoleBody['role'] | null | undefined
	>()
	for (const role of Object.keys(roles)) expect(Value.Check(setRoleBody, { role })).toBe(true)
	for (const role of ['owner', 'ADMIN', 'admin,user', null, 1])
		expect(Value.Check(setRoleBody, { role })).toBe(false)
})

it('restricts audit entity types on both the writer and the database insert', () => {
	expectTypeOf<AuditEventInput['entityType']>().toEqualTypeOf<'user' | 'project'>()
	expectTypeOf<typeof auditEvents.$inferInsert.entityType>().toEqualTypeOf<'user' | 'project'>()
})
