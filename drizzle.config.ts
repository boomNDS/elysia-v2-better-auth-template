import { defineConfig } from 'drizzle-kit'
import { localDatabaseUrl } from './src/libs/db/url'

export default defineConfig({
	dialect: 'postgresql',
	schema: './src/libs/db/table.ts',
	out: './drizzle',
	dbCredentials: {
		url: process.env.DATABASE_URL ?? localDatabaseUrl,
	},
})
