import { and, asc, eq } from 'drizzle-orm'
import type { UnwrapSchema } from 'elysia'
import { AuditEntityType } from '../../src/libs/audit/entity-type'
import { recordAuditEvent } from '../../src/libs/audit/service'
import { db } from '../../src/libs/db'
import { NotFoundError } from '../../src/libs/errors'
import { pageResult, type paginationQuery } from '../../src/libs/pagination'
import { projects } from './table'

const fields = { id: projects.id, name: projects.name }
const owned = (ownerId: string, id: string) =>
	and(eq(projects.ownerId, ownerId), eq(projects.id, id))
const missing = () => new NotFoundError('project not found')

function projectEvent(
	actorId: string,
	entityId: string,
	action: 'project.create' | 'project.update' | 'project.delete',
) {
	return { actorId, entityId, action, entityType: AuditEntityType.PROJECT }
}

export async function listProjects(
	ownerId: string,
	{ page = 1, pageSize = 20 }: UnwrapSchema<typeof paginationQuery>,
) {
	const rows = await db
		.select(fields)
		.from(projects)
		.where(eq(projects.ownerId, ownerId))
		.orderBy(asc(projects.id))
		.limit(pageSize + 1)
		.offset((page - 1) * pageSize)
	return pageResult(rows, page, pageSize)
}

export async function getProject(ownerId: string, id: string) {
	const [project] = await db.select(fields).from(projects).where(owned(ownerId, id))
	return project ?? missing()
}

export function createProject(ownerId: string, name: string) {
	return db.transaction(async (tx) => {
		const [project] = await tx
			.insert(projects)
			.values({ ownerId, name: name.trim() })
			.returning(fields)
		await recordAuditEvent(projectEvent(ownerId, project.id, 'project.create'), tx)
		return project
	})
}

export function renameProject(ownerId: string, id: string, name: string) {
	return db.transaction(async (tx) => {
		const [project] = await tx
			.update(projects)
			.set({ name: name.trim() })
			.where(owned(ownerId, id))
			.returning(fields)
		if (!project) return missing()
		await recordAuditEvent(projectEvent(ownerId, id, 'project.update'), tx)
		return project
	})
}

export function deleteProject(ownerId: string, id: string) {
	return db.transaction(async (tx) => {
		const [project] = await tx
			.delete(projects)
			.where(owned(ownerId, id))
			.returning({ id: projects.id })
		if (!project) return missing()
		await recordAuditEvent(projectEvent(ownerId, id, 'project.delete'), tx)
		return project
	})
}
