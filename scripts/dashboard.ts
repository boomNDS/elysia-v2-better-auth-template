import { $ } from 'bun'

import { databaseUrl, localUrl, postgresPort } from '../src/libs/db/config'
import { readPort } from '../src/libs/port'

export function dashboardConfig() {
	return {
		DASHBOARD_PORT: readPort('DASHBOARD_PORT', 8082),
		DASHBOARD_DATABASE_URL: databaseUrl(
			'DASHBOARD_DATABASE_URL',
			process.env.DASHBOARD_DATABASE_URL || localUrl(postgresPort(), '127.0.0.1'),
		),
	}
}

if (import.meta.main) {
	const config = dashboardConfig()
	await $`pg-boss-dashboard`.env({
		...process.env,
		HOST: '127.0.0.1',
		PORT: String(config.DASHBOARD_PORT),
		DATABASE_URL: config.DASHBOARD_DATABASE_URL,
	})
}
