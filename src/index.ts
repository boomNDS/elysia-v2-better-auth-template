import { app } from './app'
import { WorkerMode } from './libs/config'
import { sql } from './libs/db'
import { config } from './libs/env'
import { logger } from './libs/logger'
import { producer } from './libs/mailer'
import { onShutdown } from './libs/shutdown'
import { startWorker } from './libs/worker'

await producer?.start()
const stopWorker =
	producer && config.WORKER_MODE === WorkerMode.EMBEDDED ? await startWorker() : undefined
app.listen({ port: config.PORT, maxRequestBodySize: config.MAX_REQUEST_BODY_BYTES })

logger.info({ port: config.PORT, nodeEnv: config.NODE_ENV }, 'server listening')

onShutdown('server', async () => {
	await app.stop(false)
	await stopWorker?.()
	await producer?.stop()
	await sql.end()
})
