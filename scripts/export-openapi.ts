import { app } from '../src/app'

const response = await app.handle(new Request('http://localhost/openapi/json'))
if (!response.ok) throw new Error(`spec request failed: ${response.status}`)

const spec = await response.json()

await Bun.write('openapi.json', `${JSON.stringify(spec, null, 2)}\n`)
console.log('openapi.json exported')
