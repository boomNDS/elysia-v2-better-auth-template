import { $ } from 'bun'
import { dashboardConfig } from '../src/libs/config'

const config = dashboardConfig()
await $`pg-boss-dashboard`.env({
	...process.env,
	HOST: '127.0.0.1',
	PORT: String(config.DASHBOARD_PORT),
	DATABASE_URL: config.DASHBOARD_DATABASE_URL,
})
