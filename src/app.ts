import { Elysia } from 'elysia'

import { isDatabaseUp } from './libs/db'
import { authHandler } from './plugins/auth'
import { corsPlugin } from './plugins/cors'
import { requestLogger } from './plugins/logger'
import { openApi } from './plugins/openapi'
import { createRateLimiter } from './plugins/rate-limit'
import { securityHeaders } from './plugins/security-headers'
import { auditRoutes } from './routes/audit'
import { metaRoutes } from './routes/meta'
import { userRoutes } from './routes/users'

export const app = new Elysia()
	.use(securityHeaders)
	.use(corsPlugin)
	.use(createRateLimiter())
	.use(requestLogger)
	.use(authHandler)
	.use(openApi())
	.use(metaRoutes({ db: isDatabaseUp }))
	.use(userRoutes)
	.use(auditRoutes)

export type App = typeof app
