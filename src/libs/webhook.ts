import { Webhook } from 'standardwebhooks'

// Read the original bytes before any JSON parser runs.
export async function verifyWebhook(request: Request, secret: string) {
	const prefix = request.headers.has('webhook-id') ? 'webhook' : 'svix'
	const header = (name: string) => request.headers.get(prefix + '-' + name) ?? ''
	const id = header('id')
	if (!id || !secret.trim()) throw new Error('Missing webhook ID or secret')
	const event = new Webhook(secret).verify(await request.bytes(), {
		'webhook-id': id,
		'webhook-timestamp': header('timestamp'),
		'webhook-signature': header('signature'),
	})
	return { id, event }
}
