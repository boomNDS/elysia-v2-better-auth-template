import { expect } from 'bun:test'
import { eq } from 'drizzle-orm'

import { auth } from '../../src/libs/auth/better-auth'
import { db } from '../../src/libs/db'
import { user } from '../../src/libs/db/table'

export async function adminSession() {
	return (await verifiedSession('admin')).cookie
}

export async function verifiedSession(role: 'user' | 'admin') {
	const id = crypto.randomUUID()
	const email = `${id}@example.com`
	const { user: created } = await auth.api.signUpEmail({
		body: { name: 'Test account', email, password: 'test-password-long-enough' },
	})
	await db.update(user).set({ role, emailVerified: true }).where(eq(user.email, email))
	const response = await auth.api.signInEmail({
		body: { email, password: 'test-password-long-enough' },
		asResponse: true,
	})
	expect(response.status).toBe(200)
	return { id: created.id, cookie: response.headers.get('set-cookie')!.split(';')[0] }
}
