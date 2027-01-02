import { expect, it } from 'bun:test'
import { pageResult } from '../../src/libs/pagination'

it('requires an extra row before advertising another page', () => {
	expect(pageResult([1, 2], 1, 2)).toEqual({
		data: [1, 2],
		pagination: { page: 1, pageSize: 2, hasNextPage: false },
	})
	expect(pageResult([1, 2, 3], 1, 2)).toEqual({
		data: [1, 2],
		pagination: { page: 1, pageSize: 2, hasNextPage: true },
	})
})
