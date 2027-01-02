import { t } from 'elysia'

export const paginationQuery = t.Object({
	page: t.Optional(t.Numeric({ minimum: 1, maximum: 1_000_000, multipleOf: 1, default: 1 })),
	pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100, multipleOf: 1, default: 20 })),
})

export const paginationResponse = t.Object({
	page: t.Integer({ minimum: 1, maximum: 1_000_000 }),
	pageSize: t.Integer({ minimum: 1, maximum: 100 }),
	hasNextPage: t.Boolean(),
})

export function pageResult<T>(rows: T[], page: number, pageSize: number) {
	return {
		data: rows.slice(0, pageSize),
		pagination: { page, pageSize, hasNextPage: rows.length > pageSize },
	}
}
