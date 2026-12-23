// CLI-only config for `auth generate` (runs under Node, no Bun APIs).
// Keep the plugin list in sync with src/libs/auth/better-auth.ts.
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { admin as adminPlugin } from 'better-auth/plugins'

import { ac, roles } from './src/libs/auth/permissions'

export const auth = betterAuth({
	database: drizzleAdapter({}, { provider: 'pg' }),
	emailAndPassword: { enabled: true, requireEmailVerification: true },
	plugins: [adminPlugin({ ac, roles })],
})
