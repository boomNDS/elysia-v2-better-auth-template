import { Elysia } from 'elysia'

import { adminOnly, secured } from '../../libs/openapi-details'
import { authGuard, requireAdmin, requireUser } from '../../plugins/auth'
import {
	listUsersQuery,
	listUsersResponse,
	meResponse,
	setRoleBody,
	setRoleHeaders,
	setRoleParams,
	setRoleResponse,
} from './model'
import { listUsers, setUserRole } from './service'

export const userRoutes = new Elysia({ name: 'users', prefix: '/api/v1' })
	.use(authGuard)
	.get(
		'/me',
		{ beforeHandle: requireUser, response: { 200: meResponse }, detail: secured },
		({ currentUser }) => ({
			user: {
				id: currentUser!.id,
				email: currentUser!.email,
				name: currentUser!.name,
				role: currentUser!.role ?? null,
			},
		}),
	)
	.get(
		'/users',
		{
			beforeHandle: requireAdmin,
			query: listUsersQuery,
			response: { 200: listUsersResponse },
			detail: adminOnly,
		},
		({ query }) => listUsers(query),
	)
	.patch(
		'/users/:id/role',
		{
			beforeHandle: requireAdmin,
			headers: setRoleHeaders,
			params: setRoleParams,
			body: setRoleBody,
			response: { 200: setRoleResponse },
			detail: {
				...adminOnly,
				responses: {
					...adminOnly.responses,
					404: { description: 'User not found' },
					409: { description: 'Last administrator or conflicting idempotency key' },
				},
			},
		},
		({ currentUser, params, body, headers }) =>
			setUserRole({ id: currentUser!.id }, params.id, body.role, headers['idempotency-key']),
	)
