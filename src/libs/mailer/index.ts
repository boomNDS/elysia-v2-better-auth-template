import { symmetricEncrypt } from 'better-auth/crypto'
import { config, NodeEnv } from '../config'
import { logger } from '../logger'
import { mailKey, mailQueue, queueClient } from '../queue'

type Mail = {
	to: string
	subject: string
	text: string
}

export interface Mailer {
	send(mail: Mail): Promise<void>
}

const logMailer: Mailer = {
	send: (mail) => {
		logger.info({ mail }, 'outgoing mail (log driver)')
		return Promise.resolve()
	},
}

export const sentMails: Mail[] = []

const memoryMailer: Mailer = {
	send: (mail) => {
		sentMails.push(mail)
		return Promise.resolve()
	},
}

export const producer =
	config.NODE_ENV === NodeEnv.PRODUCTION
		? queueClient(config.DATABASE_URL, 'producer', config.QUEUE_POOL_MAX)
		: undefined

export const mailer: Mailer = producer
	? {
			async send(mail) {
				const ciphertext = await symmetricEncrypt({
					key: mailKey(config.BETTER_AUTH_SECRET),
					data: JSON.stringify(mail),
				})
				const id = await producer.send(mailQueue, { ciphertext })
				if (!id) throw new Error('Failed to enqueue email')
			},
		}
	: config.NODE_ENV === NodeEnv.TEST
		? memoryMailer
		: logMailer
