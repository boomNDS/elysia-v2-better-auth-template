import { pino } from 'pino'

import { name } from '../../package.json'
import { config } from './env'

export const logger = pino({
	name,
	level: config.NODE_ENV === 'test' ? 'silent' : config.LOG_LEVEL,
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
