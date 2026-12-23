import { pino } from 'pino'
import { name } from '../../package.json'
import { config, NodeEnv } from './config'

export const logger = pino({
	name,
	level: config.NODE_ENV === NodeEnv.TEST ? 'silent' : config.LOG_LEVEL,
	redact: {
		paths: [
			'req.headers.authorization',
			'req.headers.cookie',
			'res.headers["set-cookie"]',
			'*.password',
			'*.token',
			'*.refreshToken',
			'*.secret',
			'*.apiKey',
		],
		censor: '[redacted]',
	},
})
