import { expect, it } from 'bun:test'
import { config } from '../../src/libs/config'

function probe(trusted: boolean, code: string) {
	const result = Bun.spawnSync({
		cmd: [
			process.execPath,
			'--no-env-file',
			'-e',
			`
  import {app} from './src/app'
  import { config } from './src/libs/config'
  config.PORT=0
  await import('./src/index')
  const origin='http://127.0.0.1:'+app.server.port
  const send=async (path,ip,body='{}')=>(await fetch(origin+path,{
   method:'POST',headers:{'content-type':'application/json','x-real-ip':ip,'x-forwarded-for':ip,'x-internal-client-ip':ip},body
  })).status
  const statuses=[]
  ${code}
  console.log(JSON.stringify(statuses))
  process.kill(process.pid,'SIGTERM')
 `,
		],
		env: {
			NODE_ENV: 'production',
			LOG_LEVEL: 'error',
			DATABASE_URL: config.TEST_DATABASE_URL,
			BETTER_AUTH_SECRET: 'test-only-explicit-secret-0123456789abcdef',
			BETTER_AUTH_URL: 'https://api.example.com',
			ALLOWED_ORIGINS: 'https://app.example.com',
			MAX_REQUEST_BODY_BYTES: '1024',
			TRUSTED_PROXY_IPS: trusted ? '127.0.0.1' : '192.0.2.1',
		},
	})
	expect(result.exitCode).toBe(0)
	return JSON.parse(result.stdout.toString().trim().split('\n').at(-1)!)
}
for (const trusted of [true, false]) {
	it('resolves peer trust for application and Better Auth limits, trusted=' + trusted, () => {
		const statuses = probe(
			trusted,
			`
  for (let i=0;i<5;i++) statuses.push(await send('/api/auth/sign-in/email',i===4?'192.0.2.3':'192.0.2.2'))
  for(let i=0;i<10;i++) await send('/api/auth/probe','192.0.2.4')
  statuses.push(await send('/api/auth/probe','192.0.2.4'))
  statuses.push(await send('/api/auth/probe','192.0.2.5'))
 `,
		)
		expect(statuses.slice(0, 3)).not.toContain(429)
		expect(statuses[3]).toBe(429)
		expect(statuses[4] === 429).toBe(!trusted)
		expect(statuses[5]).toBe(429)
		expect(statuses[6] === 429).toBe(!trusted)
	})
}
it('enforces the body limit before routing', () => {
	expect(
		probe(
			false,
			`for(const path of ['/api/auth/sign-in/email','/probe']) statuses.push(await send(path,'192.0.2.1','x'.repeat(2048)))`,
		),
	).toEqual([413, 413])
})

it('falls back to the peer for malformed or multi-value proxy addresses', () => {
	const statuses = probe(
		true,
		`
  for(let i=0;i<4;i++) statuses.push(await send('/api/auth/sign-in/email','192.0.2.'+i+', 192.0.2.9'))
  statuses.push(await send('/api/auth/sign-in/email','unknown'))
 `,
	)
	expect(statuses.slice(-2)).toEqual([429, 429])
})

it('keeps liveness, readiness and API limits independent and bounded', () => {
	const statuses = probe(
		false,
		`
 const get=async path=>(await fetch(origin+path)).status
 for(const path of ['/api/v1/me','/health','/ready']){
  statuses.push(await get(path))
  for(let i=1;i<100;i++) await get(path)
  statuses.push(await get(path))
 }
 `,
	)
	expect(statuses).toEqual([401, 429, 200, 429, 200, 429])
})
