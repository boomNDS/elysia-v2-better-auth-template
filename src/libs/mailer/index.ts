import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto'

import { env } from '../env'
import { logger } from '../logger'
import { mailQueue, queueClient } from '../queue'

export type Mail = {
	to: string
	subject: string
	text: string
}

export interface Mailer {
	send(mail: Mail): Promise<void>
}

export const logMailer: Mailer = {
	send: (mail) => {
		logger.info({ mail }, 'outgoing mail (log driver)')
		return Promise.resolve()
	},
}

export const sentMails: Mail[] = []

export const memoryMailer: Mailer = {
	send: (mail) => {
		sentMails.push(mail)
		return Promise.resolve()
	},
}

function resendMailer(): Mailer {
	const apiKey = process.env.RESEND_API_KEY?.trim()
	const from = process.env.RESEND_FROM?.trim()
	if (!apiKey || !from) throw new Error('RESEND_API_KEY and RESEND_FROM are required in production')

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

export const delivery = env.NODE_ENV === 'production' ? resendMailer() : undefined
export const producer = delivery
	? queueClient(env.DATABASE_URL, 'producer', env.QUEUE_POOL_MAX)
	: undefined

// Keep authentication links and recipient addresses out of the job table.
const key = `auth-email:${env.BETTER_AUTH_SECRET}`
export type MailJob = { ciphertext: string }

export async function deliverJob(job: MailJob) {
	if (!delivery) throw new Error('Mail worker requires production mode')
	const data = await symmetricDecrypt({ key, data: job.ciphertext })
	await delivery.send(JSON.parse(data))
}

export const mailer: Mailer = producer
	? {
			async send(mail) {
				const ciphertext = await symmetricEncrypt({ key, data: JSON.stringify(mail) })
				const id = await producer.send(mailQueue, { ciphertext })
				if (!id) throw new Error('Failed to enqueue email')
			},
		}
	: env.NODE_ENV === 'test'
		? memoryMailer
		: logMailer
