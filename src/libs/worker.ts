import { env } from './env'
import { logger } from './logger'
import { deliverJob, type MailJob } from './mailer'
import { mailQueue, queueClient } from './queue'

export async function startWorker() {
	if (env.NODE_ENV !== 'production') throw new Error('Mail worker requires NODE_ENV=production')

	const worker = queueClient(env.DATABASE_URL, 'worker', env.QUEUE_POOL_MAX)
	await worker.start()
	await worker.work<MailJob>(mailQueue, { pollingIntervalSeconds: 1 }, async ([job]) => {
		await deliverJob(job.data)
	})

	logger.info({ queue: mailQueue }, 'worker listening')
	return () => worker.stop({ graceful: true, timeout: 12000 })
}
