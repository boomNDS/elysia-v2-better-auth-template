import { describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { Elysia } from 'elysia'
import { app } from '../../src/app'
import { db } from '../../src/libs/db'
import { user as userTable } from '../../src/libs/db/table'
import { sentMails } from '../../src/libs/mailer'
import { authHandler } from '../../src/plugins/auth'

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

		const users = await get('/api/v1/users?pageSize=100', adminCookie)
		expect(users.status).toBe(200)
		const usersBody = (await users.json()) as { data: { email: string }[] }
		expect(usersBody.data.some((listed) => listed.email === email)).toBe(true)
		expect((await post('/api/auth/sign-out', {}, adminCookie)).status).toBe(200)
		expect((await get('/api/v1/me', adminCookie)).status).toBe(401)
	})
})

it('resets a password once and requires the new password', async () => {
	const address = crypto.randomUUID() + '@example.com'
	const api = new Elysia().use(authHandler)
	const send = (path: string, body: unknown) =>
		api.handle(
			new Request('http://localhost/api/auth/' + path, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body),
			}),
		)
	expect((await send('sign-up/email', { email: address, password, name: 'Reset' })).status).toBe(
		200,
	)
	await db.update(userTable).set({ emailVerified: true }).where(eq(userTable.email, address))
	const redirectTo = 'http://localhost:3000/reset-password'
	expect((await send('request-password-reset', { email: address, redirectTo })).status).toBe(200)
	const mail = sentMails.find((m) => m.to === address && m.subject === 'Reset your password')
	const link = mail!.text.split(' ').at(-1)!
	const click = await api.handle(new Request(link))
	expect(click.status).toBe(302)
	const callback = new URL(click.headers.get('location')!)
	expect(callback.origin + callback.pathname).toBe(redirectTo)
	const token = callback.searchParams.get('token')
	expect(Boolean(token)).toBe(true)
	const newPassword = crypto.randomUUID()
	expect((await send('reset-password', { token, newPassword })).status).toBe(200)
	expect((await send('reset-password', { token, newPassword: password })).status).toBe(400)
	expect((await send('sign-in/email', { email: address, password })).status).toBe(401)
	expect((await send('sign-in/email', { email: address, password: newPassword })).status).toBe(200)
})
