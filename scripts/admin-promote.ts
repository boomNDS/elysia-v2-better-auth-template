import { config, NodeEnv } from '../src/libs/config'
import { sql } from '../src/libs/db'
import { bootstrapAdmin } from '../src/routes/users/admin'

const [flag, email, ...extra] = process.argv.slice(2)
try {
	if (flag !== '--email' || !email?.trim() || extra.length)
		throw new Error('Usage: bun run admin:promote --email user@example.com')
	if (!process.env.NODE_ENV || !process.env.DATABASE_URL)
		throw new Error('Set NODE_ENV and DATABASE_URL explicitly')
	if (config.NODE_ENV === NodeEnv.TEST) {
		const { assertTestDatabase } = await import('../test/database-safety')
		assertTestDatabase(config.TEST_DATABASE_URL, config.DATABASE_URL, config.NODE_ENV)
	}
	await bootstrapAdmin(email.trim().toLowerCase())
	console.log('First administrator promoted and audited')
} finally {
	await sql.end()
}
