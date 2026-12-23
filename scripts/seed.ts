import { eq } from 'drizzle-orm'

import { db, sql } from '../src/libs/db'
import { user } from '../src/libs/db/table'
import { env } from '../src/libs/env'

if (
	env.NODE_ENV !== 'development' ||
	!['localhost', '127.0.0.1', '[::1]', 'db'].includes(new URL(env.DATABASE_URL).hostname)
) {
	throw new Error('Refusing to seed outside a local development database')
}

const { auth } = await import('../src/libs/auth/better-auth')
const seeds = [
	{
		email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
		password: process.env.SEED_ADMIN_PASSWORD ?? 'admin-password-change-me',
		name: 'Admin',
		role: 'admin',
	},
	{
		email: process.env.SEED_USER_EMAIL ?? 'user@example.com',
		password: process.env.SEED_USER_PASSWORD ?? 'user-password-change-me',
		name: 'User',
		role: 'user',
	},
]

for (const seed of seeds) {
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
