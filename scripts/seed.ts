import { eq } from 'drizzle-orm'

import { NodeEnv, seedConfig } from '../src/libs/config'
import { db, sql } from '../src/libs/db'
import { user } from '../src/libs/db/table'
import { config } from '../src/libs/env'

if (
	config.NODE_ENV !== NodeEnv.DEVELOPMENT ||
	!['localhost', '127.0.0.1', '[::1]', 'db'].includes(new URL(config.DATABASE_URL).hostname)
) {
	throw new Error('Refusing to seed outside a local development database')
}

const { auth } = await import('../src/libs/auth/better-auth')
for (const seed of seedConfig()) {
	const existing = await db.select({ id: user.id }).from(user).where(eq(user.email, seed.email))
	if (existing.length > 0) {
		console.log(`skip ${seed.email} (already exists)`)
		continue
	}

	await auth.api.signUpEmail({
		body: { email: seed.email, password: seed.password, name: seed.name },
	})
	await db
		.update(user)
		.set({ emailVerified: true, role: seed.role })
		.where(eq(user.email, seed.email))
	console.log(`seeded ${seed.email} (${seed.role})`)
}

await sql.end()
