import { Type } from 'typebox'
import { Value } from 'typebox/value'

const Port = Type.Integer({ minimum: 1, maximum: 65535 })

export function readPort(name: string, fallback: number) {
	const value = process.env[name]
	if (value === undefined || (name !== 'PORT' && value === '')) return fallback
	const port = Number(value)
	if (!/^[1-9]\d*$/.test(value) || !Value.Check(Port, port))
		throw new Error(`${name} must be a port from 1 to 65535`)
	return port
}
