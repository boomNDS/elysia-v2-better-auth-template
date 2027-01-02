import { symmetricDecrypt } from 'better-auth/crypto'
import { config, NodeEnv } from './config'
import { logger } from './logger'
import { resendMailer } from './mailer/resend'
import { mailKey, mailQueue, queueClient } from './queue'

export async function startWorker() {
	if (config.NODE_ENV !== NodeEnv.PRODUCTION)
		throw new Error('Mail worker requires NODE_ENV=production')

	const delivery = resendMailer()
	const key = mailKey(config.BETTER_AUTH_SECRET)
	const worker = queueClient(config.DATABASE_URL, 'worker', config.QUEUE_POOL_MAX)
	await worker.start()
	await worker.work<{ ciphertext: string }>(
		mailQueue,
		{ pollingIntervalSeconds: 1 },
		async ([job]) => {
			const data = await symmetricDecrypt({ key, data: job.data.ciphertext })
			await delivery.send(JSON.parse(data))
		},
	)

	logger.info({ queue: mailQueue }, 'worker listening')
	return () => worker.stop({ graceful: true, timeout: 12000 })
}
