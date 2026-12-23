import { cors } from '@elysia/cors'
import { Elysia } from 'elysia'

import { config } from '../libs/config'

export const corsPlugin = new Elysia({ name: 'cors' }).use(
	cors({
		origin: config.ALLOWED_ORIGINS,
		credentials: true,
	}),
)
