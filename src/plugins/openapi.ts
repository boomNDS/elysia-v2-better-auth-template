import { openapi } from '@elysia/openapi'
import type { Elysia } from 'elysia'

import { name, version } from '../../package.json'

const specPath = '/openapi.json'

export const openApi = () => (app: Elysia) =>
	app
		.onAfterHandle(({ path, responseValue: response }) => {
			if (path !== specPath || !response || typeof response !== 'object' || !('paths' in response))
				return
			// @elysia/openapi rc.2 still replaces detail.responses when a response schema exists.
			// Restore the declared error media types/examples without replacing success schemas.
			const spec = response as {
				paths: Record<string, Record<string, { responses?: Record<string, unknown> }>>
			}
			for (const route of app.routes) {
				const declared = route.hooks.detail?.responses
				if (!declared) continue
				const key = route.path.replace(/:([^/]+)/g, '{$1}')
				const operation = spec.paths[key]?.[route.method.toLowerCase()]
				if (operation) operation.responses = { ...operation.responses, ...declared }
			}
		})
		.use(
			openapi({
				path: '/docs',
				specPath,
				documentation: {
					info: {
						title: name,
						version,
						description: 'Authentication, roles and audit events.',
					},
					components: {
						securitySchemes: {
							sessionCookie: {
								type: 'apiKey',
								in: 'cookie',
								name: 'better-auth.session_token',
							},
						},
					},
				},
			}),
		)
