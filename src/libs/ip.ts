import { isIP } from 'node:net'

export function normalizeIp(value: string) {
	if (value.includes('%')) return
	const family = isIP(value)
	if (family === 4) return value
	if (family !== 6) return
	const ip = new URL(`http://[${value}]`).hostname.slice(1, -1)
	if (!ip.startsWith('::ffff:')) return ip
	const [a, b] = ip
		.slice(7)
		.split(':')
		.map((part) => Number.parseInt(part, 16))
	return [a >> 8, a & 255, b >> 8, b & 255].join('.')
}

export const clientIpHeader = 'x-internal-client-ip'
