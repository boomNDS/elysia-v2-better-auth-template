import { expect, it } from 'bun:test'
import { Webhook } from 'standardwebhooks'

it('signs short-lived PUT URLs with fresh object keys on a custom S3 endpoint', async () => {
	const { createUpload } = await import('../../src/libs/storage')
	const client = new Bun.S3Client({
		bucket: 'uploads',
		endpoint: 'https://storage.example.com',
		region: 'us-east-1',
		accessKeyId: 'test-only',
		secretAccessKey: 'test-only',
	})
	const first = createUpload(client)
	const url = new URL(first.url)
	expect(url.origin).toBe('https://storage.example.com')
	expect(url.pathname).toBe('/uploads/' + first.key)
	expect(url.searchParams.get('X-Amz-Expires')).toBe('300')
	expect(url.searchParams.has('X-Amz-Signature')).toBe(true)
	expect(createUpload(client).key).not.toBe(first.key)
})

it('verifies raw signed events and rejects altered or stale deliveries', async () => {
	const { verifyWebhook } = await import('../../src/libs/webhook')
	const secret = 'whsec_' + Buffer.alloc(32, 7).toString('base64')
	const signer = new Webhook(secret)
	const body = '{"ok": true}'
	const request = (prefix: string, date: Date, payload = body) =>
		new Request('https://example.com/hook', {
			method: 'POST',
			body: payload,
			headers: {
				[prefix + '-id']: 'msg_test',
				[prefix + '-timestamp']: String(Math.floor(date.getTime() / 1000)),
				[prefix + '-signature']: signer.sign('msg_test', date, body),
			},
		})
	for (const prefix of ['svix', 'webhook']) {
		expect(await verifyWebhook(request(prefix, new Date()), secret)).toEqual({
			id: 'msg_test',
			event: { ok: true },
		})
		await expect(
			verifyWebhook(request(prefix, new Date(), '{"ok":true}'), secret),
		).rejects.toThrow()
		await expect(verifyWebhook(request(prefix, new Date(0)), secret)).rejects.toThrow()
	}
})
