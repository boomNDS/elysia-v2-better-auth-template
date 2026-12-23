import { describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'

import { app } from '../../src/app'
import { db } from '../../src/libs/db'
import { user as userTable } from '../../src/libs/db/table'
import { sentMails } from '../../src/libs/mailer'

const email = `auth-test-${Date.now()}@example.com`
const password = 'correct-horse-battery-staple'

const post = (path: string, body: unknown, cookie?: string) =>
	app.handle(
		new Request(`http://localhost${path}`, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				...(cookie ? { cookie } : {}),
			},
			body: JSON.stringify(body),
		}),
	)

const get = (path: string, cookie?: string) =>
	app.handle(
		new Request(`http://localhost${path}`, {
			headers: cookie ? { cookie } : {},
		}),
	)

const sessionCookie = (response: Response) => {
	const setCookie = response.headers.get('set-cookie')
	expect(setCookie).toBeTruthy()
	return setCookie!.split(';')[0]
}

describe('auth flow', () => {
	it('runs signup → verify → login → protected routes end-to-end', async () => {
		const signup = await post('/api/auth/sign-up/email', {
			name: 'Auth Test',
			email,
			password,
		})
		expect(signup.status).toBe(200)

		const verificationMail = sentMails.find((mail) => mail.to === email)
		expect(verificationMail).toBeTruthy()
		const url = /https?:\/\/\S+/.exec(verificationMail!.text)?.[0]
		expect(url).toBeTruthy()
		const verifyUrl = new URL(url!)

		const unverifiedLogin = await post('/api/auth/sign-in/email', { email, password })
		expect(unverifiedLogin.status).toBe(403)

		const verify = await get(`${verifyUrl.pathname}${verifyUrl.search}`)
		expect([200, 302]).toContain(verify.status)

		const login = await post('/api/auth/sign-in/email', { email, password })
		expect(login.status).toBe(200)
		const cookie = sessionCookie(login)

		const anonymous = await get('/api/v1/me')
		expect(anonymous.status).toBe(401)
		expect(((await anonymous.json()) as Record<string, unknown>).code).toBe('UNAUTHORIZED')

		const me = await get('/api/v1/me', cookie)
		expect(me.status).toBe(200)
		const meBody = (await me.json()) as { user: { email: string; role: string } }
		expect(meBody.user.email).toBe(email)
		expect(meBody.user.role).toBe('user')

		const forbiddenUsers = await get('/api/v1/users', cookie)
		expect(forbiddenUsers.status).toBe(403)
		expect(((await forbiddenUsers.json()) as Record<string, unknown>).code).toBe('FORBIDDEN')

		await db.update(userTable).set({ role: 'admin' }).where(eq(userTable.email, email))

		const adminLogin = await post('/api/auth/sign-in/email', { email, password })
		expect(adminLogin.status).toBe(200)
		const adminCookie = sessionCookie(adminLogin)

		const users = await get('/api/v1/users', adminCookie)
		expect(users.status).toBe(200)
		const usersBody = (await users.json()) as { users: { email: string }[] }
		expect(usersBody.users.some((listed) => listed.email === email)).toBe(true)
	})
})
