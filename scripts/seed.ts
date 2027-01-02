import { eq } from 'drizzle-orm'

import { Role } from '../src/libs/auth/role'
import { config, NodeEnv } from '../src/libs/config'
import { db, sql } from '../src/libs/db'
import { user } from '../src/libs/db/table'

if (
	config.NODE_ENV !== NodeEnv.DEVELOPMENT ||
	!['localhost', '127.0.0.1', '[::1]', 'db'].includes(new URL(config.DATABASE_URL).hostname)
) {
	throw new Error('Refusing to seed outside a local development database')
}

function seedConfig() {
	return [
		{
			email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
			password: process.env.SEED_ADMIN_PASSWORD ?? 'admin-password-change-me',
			name: 'Admin',
			role: Role.ADMIN,
		},
		{
			email: process.env.SEED_USER_EMAIL ?? 'user@example.com',
			password: process.env.SEED_USER_PASSWORD ?? 'user-password-change-me',
			name: 'User',
			role: Role.USER,
		},
	] as const
}

const { auth } = await import('../src/libs/auth/better-auth')
for (const seed of seedConfig()) {
	const email = seed.email.trim().toLowerCase()
	const existing = await db.select({ id: user.id }).from(user).where(eq(user.email, email))
	if (existing.length > 0) {
		console.log(`skip ${email} (already exists)`)
		continue
	}

	const { user: created } = await auth.api.signUpEmail({
		body: { email, password: seed.password, name: seed.name },
	})
	await db.update(user).set({ emailVerified: true, role: seed.role }).where(eq(user.id, created.id))
	console.log(`seeded ${email} (${seed.role})`)
}

await sql.end()
