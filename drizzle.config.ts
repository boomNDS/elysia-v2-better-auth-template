import { defineConfig } from 'drizzle-kit'
import { databaseConfig } from './src/libs/db/config'

export default defineConfig({
	dialect: 'postgresql',
	schema: './src/libs/db/table.ts',
	out: './drizzle',
	dbCredentials: {
		url: databaseConfig().DATABASE_URL,
	},
})
