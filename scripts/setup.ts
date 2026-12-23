import { randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { SQL } from 'bun'

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development')
	throw new Error('Setup is for local development only')
const url = 'postgres://postgres:postgres@127.0.0.1:5432/app'
if (
	process.env.DATABASE_URL &&
	![url, url.replace('127.0.0.1', 'localhost')].includes(process.env.DATABASE_URL)
)
	throw new Error('Setup requires the local Compose database')

function run(cmd: string[], capture = false) {
	const result = Bun.spawnSync({
		cmd,
		stdout: capture ? 'pipe' : 'inherit',
		stderr: 'inherit',
		env: { ...process.env, DATABASE_URL: url },
	})
	if (result.exitCode !== 0) throw new Error(`${cmd[0]} failed`)
	return result.stdout?.toString().trim()
}

run([process.execPath, '--no-env-file', 'install', '--frozen-lockfile'])
const compose = ['docker', 'compose', '--env-file', '/dev/null', '-f', 'docker-compose.yml']
run([...compose, 'up', '--wait', '-d', 'db'])
if (run([...compose, 'port', 'db', '5432'], true) !== '127.0.0.1:5432')
	throw new Error('Unexpected database port')
// A remote Docker context can publish the same port on a different machine.
const cluster = run(
	[
		...compose,
		'exec',
		'-T',
		'db',
		'psql',
		'-U',
		'postgres',
		'-d',
		'app',
		'-Atc',
		'select system_identifier from pg_control_system()',
	],
	true,
)
const sql = new SQL(url)
try {
	const [actual] =
		await sql`select system_identifier::text as id, current_database() as name from pg_control_system()`
	if (!cluster || actual.id !== cluster || actual.name !== 'app')
		throw new Error('Refusing to migrate a different database')
} finally {
	await sql.end()
}
await writeFile('.env', `BETTER_AUTH_SECRET=${randomBytes(32).toString('hex')}\n`, {
	flag: 'wx',
	mode: 0o600,
}).catch((error) => {
	if (error.code !== 'EEXIST') throw error
	console.log('Existing .env preserved. Setup targets only the default Compose database.')
})
run([process.execPath, '--no-env-file', 'scripts/migrate.ts'])
console.log('Local setup complete. Run bun run dev.')
