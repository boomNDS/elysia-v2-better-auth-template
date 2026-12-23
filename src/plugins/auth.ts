import { Elysia } from 'elysia'
import { auth } from '../libs/auth/better-auth'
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
