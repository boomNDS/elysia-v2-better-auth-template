import { expect } from 'bun:test'
import { eq } from 'drizzle-orm'

import { auth } from '../../src/libs/auth/better-auth'
import { db } from '../../src/libs/db'
import { user } from '../../src/libs/db/table'

export async function adminSession() {
	const id = crypto.randomUUID()
	const email = `${id}@example.com`
	await auth.api.signUpEmail({
		body: { name: 'Admin', email, password: 'test-password-long-enough' },
	})
	await db.update(user).set({ role: 'admin', emailVerified: true }).where(eq(user.email, email))
	const response = await auth.api.signInEmail({
		body: { email, password: 'test-password-long-enough' },
		asResponse: true,
	})
	expect(response.status).toBe(200)
	return response.headers.get('set-cookie')!.split(';')[0]
}
