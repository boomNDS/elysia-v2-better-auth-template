import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { parseArgs } from 'node:util'

const template = 'elysia-v2-better-auth-template'
const usage = 'bun run init [name] [--version 0.1.0] [--description "My API"] [--repo owner/repo]'

function workspaceName(lock: string) {
	const parsed = Bun.JSONC.parse(lock) as { workspaces?: { '': { name: string } } }
	return parsed.workspaces?.['']?.name
}

function init() {
	const { values, positionals } = parseArgs({
		args: process.argv.slice(2),
		allowPositionals: true,
		options: {
			version: { type: 'string', default: '0.1.0' },
			description: { type: 'string' },
			repo: { type: 'string' },
			help: { type: 'boolean' },
		},
	})
	if (values.help) return console.log(usage)
	const name = positionals[0] ?? basename(process.cwd()).toLowerCase()
	const { repo, version } = values
	const description =
		values.description?.trim() ??
		'A Bun API with Elysia 2 RC, Better Auth, PostgreSQL and Drizzle ORM.'
	if (
		positionals.length > 1 ||
		name.length > 214 ||
		!/^[a-z0-9][a-z0-9._-]*$/.test(name) ||
		name === template
	)
		throw new Error('Choose a new lowercase package name, for example inventory-api.')
	if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(version))
		throw new Error('Use a version such as 0.1.0.')
	if (repo !== undefined && !/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_][a-zA-Z0-9._-]*$/.test(repo))
		throw new Error('Use --repo owner/repository.')
	if (!description || /[\r\n]/.test(description))
		throw new Error('Provide a single-line description.')

	const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
	const lock = readFileSync('bun.lock', 'utf8')
	const readme = readFileSync('README.md', 'utf8')
	const section = /<!-- template:start -->[\s\S]*?<!-- template:end -->\r?\n\r?\n/
	if (manifest.name !== template || workspaceName(lock) !== template || !section.test(readme))
		throw new Error(
			'Expected an uninitialized template with matching package.json, bun.lock and README.md.',
		)

	// Preserve Bun's JSONC formatting and all package resolutions.
	const nextLock = lock.replace(
		/("workspaces"\s*:\s*\{\s*""\s*:\s*\{\s*"name"\s*:\s*)"[^"]*"/,
		(_, prefix) => prefix + JSON.stringify(name),
	)
	if (workspaceName(nextLock) !== name) throw new Error('Unexpected bun.lock workspace format.')
	Object.assign(manifest, { name, version, description })
	const repository = repo ? 'https://github.com/' + repo : undefined
	if (repository) manifest.repository = repository
	const nextReadme = readme
		.replace(section, '')
		.replace(/^# Elysia v2 \+ Better Auth/m, '# ' + name)
		.replace(/^A Bun API template with .*$/m, () => description)
		.replace(/^\[!\[CI\].*?\]\([^)]*\) /m, (badge) =>
			repository ? badge.replaceAll('https://github.com/boomNDS/' + template, repository) : '',
		)
	writeFileSync('README.md', nextReadme)
	writeFileSync('bun.lock', nextLock)
	writeFileSync('package.json', JSON.stringify(manifest, null, '\t') + '\n')
	console.log(`Initialized ${name} ${version}. Run bun run setup to start local development.`)
}

try {
	init()
} catch (error) {
	console.error(error instanceof Error ? error.message : 'Initialization failed')
	process.exitCode = 1
}
