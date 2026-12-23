import { createAccessControl } from 'better-auth/plugins/access'
import { adminAc, defaultStatements } from 'better-auth/plugins/admin/access'

const statement = {
	...defaultStatements,
	audit: ['read'],
} as const

export const ac = createAccessControl(statement)

export const user = ac.newRole({})

export const admin = ac.newRole({
	...adminAc.statements,
	audit: ['read'],
})

export const roles = { user, admin } as const
