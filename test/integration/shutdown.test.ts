import { expect, it } from 'bun:test'

for (const [signal, flags] of [
	['SIGTERM', []],
	['SIGINT', []],
	['SIGTERM', ['--hot']],
] as const) {
	it(`drains an active request on ${signal}${flags.length ? ' with hot reload' : ''} and exits cleanly`, async () => {
		const child = Bun.spawn({
			cmd: [
				process.execPath,
				...flags,
				'--no-env-file',
				'-e',
				`
				import { app } from './src/app'
				app.get('/drain', async () => {
					process.kill(process.pid, '${signal}')
					await Bun.sleep(100)
					return 'finished'
				})
				const { config } = await import('./src/libs/config')
				config.PORT = 0
				await import('./src/index')
				const response = await fetch('http://127.0.0.1:' + app.server.port + '/drain')
				console.log(await response.text())
			`,
			],
			env: { NODE_ENV: 'test', PORT: '3000' },
			stdout: 'pipe',
			stderr: 'pipe',
		})
		const deadline = setTimeout(() => child.kill('SIGKILL'), 4000)
		try {
			expect(await child.exited).toBe(0)
			expect((await child.stdout.text()).trim()).toBe('finished')
		} finally {
			clearTimeout(deadline)
		}
	})
}
