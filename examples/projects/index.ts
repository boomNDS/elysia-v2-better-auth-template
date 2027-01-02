import { Elysia, status } from 'elysia'
import { secured } from '../../src/libs/openapi-details'
import { paginationQuery } from '../../src/libs/pagination'
import { authGuard, requireUser } from '../../src/plugins/auth'
import { project, projectBody, projectId, projectList } from './model'
import { createProject, deleteProject, getProject, listProjects, renameProject } from './service'

const collection = {
	...secured,
	responses: { ...secured.responses, 422: { description: 'Request validation failed' } },
}
const item = {
	...collection,
	responses: { ...collection.responses, 404: { description: 'Project not found' } },
}

export const projectRoutes = new Elysia({ name: 'projects', prefix: '/api/v1/projects' })
	.use(authGuard)
	.get(
		'',
		{
			beforeHandle: requireUser,
			query: paginationQuery,
			response: { 200: projectList },
			detail: collection,
		},
		({ currentUser, query }) => listProjects(currentUser!.id, query),
	)
	.post(
		'',
		{
			beforeHandle: requireUser,
			body: projectBody,
			response: { 201: project },
			detail: collection,
		},
		async ({ currentUser, body }) => status(201, await createProject(currentUser!.id, body.name)),
	)
	.get(
		'/:id',
		{ beforeHandle: requireUser, params: projectId, response: { 200: project }, detail: item },
		({ currentUser, params }) => getProject(currentUser!.id, params.id),
	)
	.patch(
		'/:id',
		{
			beforeHandle: requireUser,
			params: projectId,
			body: projectBody,
			response: { 200: project },
			detail: item,
		},
		({ currentUser, params, body }) => renameProject(currentUser!.id, params.id, body.name),
	)
	.delete(
		'/:id',
		{ beforeHandle: requireUser, params: projectId, response: { 200: projectId }, detail: item },
		({ currentUser, params }) => deleteProject(currentUser!.id, params.id),
	)
