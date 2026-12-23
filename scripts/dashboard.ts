import { $ } from 'bun'
import { localDatabaseUrl } from '../src/libs/db/url'

// Keep the dashboard independent of the API's DATABASE_URL.
const url = process.env.DASHBOARD_DATABASE_URL || localDatabaseUrl.replace('localhost', '127.0.0.1')
await $`pg-boss-dashboard`.env({
	...process.env,
	HOST: '127.0.0.1',
	PORT: '8082',
	DATABASE_URL: url,
})
