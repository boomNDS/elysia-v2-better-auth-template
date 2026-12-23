import { NodeEnv } from './config'
import { config } from './env'
import { logger } from './logger'
import { deliverJob, type MailJob } from './mailer'
import { mailQueue, queueClient } from './queue'

export async function startWorker() {
	if (config.NODE_ENV !== NodeEnv.PRODUCTION)
		throw new Error('Mail worker requires NODE_ENV=production')

	const worker = queueClient(config.DATABASE_URL, 'worker', config.QUEUE_POOL_MAX)
	await worker.start()
	await worker.work<MailJob>(mailQueue, { pollingIntervalSeconds: 1 }, async ([job]) => {
		await deliverJob(job.data)
	})

	logger.info({ queue: mailQueue }, 'worker listening')
	return () => worker.stop({ graceful: true, timeout: 12000 })
}
