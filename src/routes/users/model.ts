import { t, type UnwrapSchema } from 'elysia'
import { type Static, Type } from 'typebox'
import { Role } from '../../libs/auth/role'

import { paginationQuery, paginationResponse } from '../../libs/pagination'

export const setRoleHeaders = t.Object({
	'idempotency-key': t.Optional(t.String({ pattern: '^[A-Za-z0-9._:-]{1,128}$' })),
})
export const setRoleParams = Type.Object({
	id: Type.String(),
})

export const setRoleBody = Type.Object({
	role: Type.Enum(Role),
})

export type SetRoleBody = Static<typeof setRoleBody>

export const listUsersQuery = paginationQuery
export type ListUsersQuery = UnwrapSchema<typeof listUsersQuery>

export const publicUser = t.Object({
	id: t.String(),
	email: t.String(),
	name: t.String(),
	role: t.Union([t.String(), t.Null()]),
})

export const meResponse = t.Object({ user: publicUser })
export const listUsersResponse = t.Object({
	data: t.Array(publicUser),
	pagination: paginationResponse,
})
export const setRoleResponse = t.Object({ id: t.String(), role: setRoleBody.properties.role })
