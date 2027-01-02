import { logger } from '../logger'
import type { Mailer } from './index'

export function resendMailer(): Mailer {
	const apiKey = process.env.RESEND_API_KEY?.trim()
	const from = process.env.RESEND_FROM?.trim()
	if (!apiKey || !from)
		throw new Error('RESEND_API_KEY and RESEND_FROM are required for mail delivery')

	return {
		async send(mail) {
			const body = JSON.stringify({ from, to: mail.to, subject: mail.subject, text: mail.text })
			const key = new Bun.CryptoHasher('sha256').update(body).digest('hex')
			let status: number | undefined
			try {
				const response = await fetch('https://api.resend.com/emails', {
					method: 'POST',
					headers: {
						Authorization: `Bearer ${apiKey}`,
						'Content-Type': 'application/json',
						'Idempotency-Key': key,
					},
					body,
					signal: AbortSignal.timeout(5000),
					redirect: 'error',
				})
				status = response.status
				if (response.ok && ((await response.json()) as { id?: string }).id) return
			} catch {
				// Provider errors can contain the recipient or authentication link.
			}
			logger.error({ provider: 'resend', status }, 'email delivery failed')
			throw new Error('Email delivery failed')
		},
	}
}
