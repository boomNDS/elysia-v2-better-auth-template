import { Elysia } from 'elysia'

import { config } from '../libs/config'
import { clientIpHeader, normalizeIp } from '../libs/ip'

// Only the last trusted proxy may set X-Real-IP. Never accept a client-supplied internal header.
export const clientAddress = new Elysia({ name: 'client-address' }).onRequest(
	({ request, server }) => {
		const peer = normalizeIp(server?.requestIP(request)?.address ?? '')
		request.headers.delete(clientIpHeader)
		if (!peer) return
		const client = config.TRUSTED_PROXY_IPS.includes(peer)
			? normalizeIp(request.headers.get('x-real-ip') ?? '')
			: undefined
		request.headers.set(clientIpHeader, client ?? peer)
	},
)
