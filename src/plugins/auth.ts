import { Elysia } from 'elysia'
import { auth } from '../libs/auth/better-auth'
import { roles } from '../libs/auth/permissions'
import { Role } from '../libs/auth/role'
import { ForbiddenError, UnauthorizedError } from '../libs/errors'
import { clientAddress } from './client-address'

export const authHandler = new Elysia({ name: 'auth-handler' })
	.use(clientAddress)
	.mount(auth.handler)

export const authGuard = new Elysia({ name: 'auth-guard' }).derive(
	'plugin',
	async ({ request }) => {
		const session = await auth.api.getSession({ headers: request.headers })
		return {
			currentUser: session?.user ?? null,
		}
	},
)

type GuardContext = {
	currentUser: { role?: string | null } | null
}

export const requireUser = ({ currentUser }: GuardContext) => {
	if (!currentUser) return new UnauthorizedError('authentication required')
}

export const requireAdmin = ({ currentUser }: GuardContext) => {
	if (!currentUser) return new UnauthorizedError('authentication required')
	if (currentUser.role !== Role.ADMIN) return new ForbiddenError('admin role required')
}

export const requireAuditRead = ({ currentUser }: GuardContext) => {
	if (!currentUser) return new UnauthorizedError('authentication required')
	const role = currentUser.role
	if (
		!role ||
		!Object.hasOwn(roles, role) ||
		!roles[role as Role].authorize({ audit: ['read'] }).success
	)
		return new ForbiddenError('audit read permission required')
}
