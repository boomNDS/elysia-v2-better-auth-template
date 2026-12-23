import { t } from 'elysia'

export const healthResponse = t.Object({ status: t.Literal('ok') })
export const readyResponse = t.Object({
	status: t.Literal('ready'),
	checks: t.Object({ db: t.Literal('ok') }),
})
export const notReadyResponse = t.Object({
	status: t.Literal('not_ready'),
	checks: t.Object({ db: t.Literal('error') }),
})
