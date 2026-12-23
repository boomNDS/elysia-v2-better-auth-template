import { t } from 'elysia'

export const paginationQuery = t.Object({
	page: t.Optional(t.Numeric({ minimum: 1, maximum: 1_000_000, multipleOf: 1, default: 1 })),
	pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100, multipleOf: 1, default: 20 })),
})
