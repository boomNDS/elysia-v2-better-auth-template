import { afterEach, expect, it } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const dirs: string[] = []
afterEach(() => {
	for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function fixture() {
	const dir = mkdtempSync(join(tmpdir(), 'sample-api-'))
	dirs.push(dir)
	const name = 'elysia-v2-better-auth-template'
	const ci = 'https://github.com/boomNDS/' + name + '/actions/workflows/ci.yml'
	const write = (file: string, text: string) => writeFileSync(join(dir, file), text)
	const read = (file: string) => readFileSync(join(dir, file), 'utf8')
	write('package.json', JSON.stringify({ name, private: true, version: '1.0.0', license: 'MIT' }))
	write('bun.lock', `{"workspaces":{"":{"name":"${name}",},},"packages":{},}`)
	write(
		'README.md',
		`# Elysia v2 + Better Auth

[![CI](${ci}/badge.svg?branch=main)](${ci}) ![Bun](badge)

A Bun API template with Elysia 2 RC, Better Auth, PostgreSQL and Drizzle ORM.

## Setup

<!-- template:start -->
Custom setup
<!-- template:end -->

Keep my notes.
`,
	)
	const run = (...args: string[]) =>
		Bun.spawnSync({
			cmd: [process.execPath, '--no-env-file', resolve('scripts/init.ts'), ...args],
			cwd: dir,
			stdin: 'ignore',
		})
	return { read, write, run, dir }
}

it('customizes project metadata and README once without changing dependencies', () => {
	const { read, run } = fixture()
	const lock = read('bun.lock')
	const result = run(
		'inventory-api',
		'--repo',
		'team/inventory',
		'--version',
		'2.1.0',
		'--description',
		'Stock levels and orders.',
	)
	expect(result.exitCode).toBe(0)
	expect(JSON.parse(read('package.json'))).toMatchObject({
		name: 'inventory-api',
		version: '2.1.0',
		private: true,
		license: 'MIT',
		description: 'Stock levels and orders.',
		repository: 'https://github.com/team/inventory',
	})
	expect(read('bun.lock')).toBe(lock.replace('elysia-v2-better-auth-template', 'inventory-api'))
	const doc = read('README.md')
	expect(doc).toStartWith('# inventory-api\n')
	expect(doc).toContain('Stock levels and orders.')
	expect(doc.match(/github.com\/team\/inventory\//g)).toHaveLength(2)
	expect(doc).toContain('Keep my notes.')
	expect(doc).not.toContain('Custom setup')
	expect(run('other').exitCode).not.toBe(0)
	expect(read('README.md')).toBe(doc)
})

it('defaults to directory name and removes the upstream CI badge without a repository', () => {
	const { read, run, dir } = fixture()
	expect(run().exitCode).toBe(0)
	expect(JSON.parse(read('package.json'))).toMatchObject({
		name: dir.split('/').at(-1)!.toLowerCase(),
		version: '0.1.0',
	})
	expect(read('README.md')).not.toContain('github.com')
	expect(read('README.md')).toContain('![Bun](badge)')
})

it('rejects invalid arguments and mismatched files before writing', () => {
	const { read, write, run } = fixture()
	const files = ['package.json', 'bun.lock', 'README.md']
	for (const args of [
		['../oops'],
		['example', '--repo', 'invalid'],
		['example', '--version', 'bad'],
		['example', '--description', 'line\nbreak'],
		['example', '--unknown'],
	]) {
		const before = files.map(read)
		expect(run(...args).exitCode).not.toBe(0)
		expect(files.map(read)).toEqual(before)
	}
	write('bun.lock', '{"workspaces":{"":{"name":"different"}}}')
	const before = files.map(read)
	expect(run('example').exitCode).not.toBe(0)
	expect(files.map(read)).toEqual(before)
})
