import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { admin as adminPlugin } from 'better-auth/plugins'

import { name } from '../../../package.json'
import { config } from '../config'
import { db } from '../db'
import * as schema from '../db/table'
import { clientIpHeader } from '../ip'
import { mailer } from '../mailer'
import { ac, roles } from './permissions'

export const auth = betterAuth({
	appName: name,
	advanced: { ipAddress: { ipAddressHeaders: [clientIpHeader], ipv6Subnet: 128 } },
	baseURL: config.BETTER_AUTH_URL,
	secret: config.BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg', schema }),
	emailAndPassword: {
		enabled: true,
		requireEmailVerification: true,
		sendResetPassword: ({ user, url }) =>
			mailer.send({
				to: user.email,
				subject: 'Reset your password',
				text: `Reset your password: ${url}`,
			}),
	},
	emailVerification: {
		autoSignInAfterVerification: true,
		sendVerificationEmail: ({ user, url }) =>
			mailer.send({
				to: user.email,
				subject: 'Verify your email',
				text: `Verify your email: ${url}`,
			}),
	},
	trustedOrigins: config.ALLOWED_ORIGINS,
	// Expose admin data and mutations only through guarded application routes.
	disabledPaths: [
		'/admin/get-user',
		'/admin/list-users',
		'/admin/list-user-sessions',
		'/admin/has-permission',
		'/admin/set-role',
		'/admin/update-user',
		'/admin/create-user',
		'/admin/ban-user',
		'/admin/unban-user',
		'/admin/remove-user',
		'/admin/set-user-password',
		'/admin/impersonate-user',
		'/admin/stop-impersonating',
		'/admin/revoke-user-session',
		'/admin/revoke-user-sessions',
	],
	plugins: [adminPlugin({ ac, roles })],
})
