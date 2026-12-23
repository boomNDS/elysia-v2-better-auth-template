import { cors } from '@elysia/cors'
import { Elysia } from 'elysia'

import { env } from '../libs/env'

export const corsPlugin = new Elysia({ name: 'cors' }).use(
	cors({
		origin: env.ALLOWED_ORIGINS,
		credentials: true,
	}),
)
