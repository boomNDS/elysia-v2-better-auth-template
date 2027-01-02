import { t } from 'elysia'
import { paginationResponse } from '../../src/libs/pagination'

export const projectId = t.Object({ id: t.String({ format: 'uuid' }) })
export const projectBody = t.Object(
	{ name: t.String({ minLength: 1, maxLength: 120, pattern: '\\S' }) },
	{ additionalProperties: false },
)
export const project = t.Object({ ...projectId.properties, name: t.String() })
export const projectList = t.Object({ data: t.Array(project), pagination: paginationResponse })
