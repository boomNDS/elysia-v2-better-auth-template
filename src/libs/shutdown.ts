import { logger } from './logger'

export function onShutdown(name: string, close: () => Promise<void>) {
	let stopping = false
	async function shutdown(signal: string) {
		if (stopping) return
		stopping = true
		logger.info({ signal }, `${name} stopping`)
		const deadline = setTimeout(() => {
			logger.error('shutdown timed out')
			process.exit(1)
		}, 15_000)
		deadline.unref()

		try {
			await close()
			logger.info(`${name} stopped`)
		} catch {
			logger.error('shutdown failed')
			process.exitCode = 1
		}
		// Bun's hot reloader keeps the event loop alive after all resources close.
		if (process.execArgv.includes('--hot')) setImmediate(() => process.exit(process.exitCode ?? 0))
	}

	process.on('SIGTERM', () => shutdown('SIGTERM'))
	process.on('SIGINT', () => shutdown('SIGINT'))
}
