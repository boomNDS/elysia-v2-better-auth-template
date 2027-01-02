import { index, pgTable, text, uuid, varchar } from 'drizzle-orm/pg-core'
import { user } from '../../src/libs/db/auth-schema'

export const projects = pgTable(
	'projects',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		ownerId: text('owner_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		name: varchar('name', { length: 120 }).notNull(),
	},
	(table) => [index('projects_owner_id_id_idx').on(table.ownerId, table.id)],
)
