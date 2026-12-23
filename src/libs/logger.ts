import { pino } from 'pino'

import { name } from '../../package.json'
import { env } from './env'

export const logger = pino({
	name,
	level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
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
