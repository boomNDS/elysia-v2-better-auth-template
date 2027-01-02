import { treaty } from '@elysia/eden'
import type { App } from '../src/app'

// In a browser the session travels with requests to the configured API origin.
export function createClient(origin: string) {
	const api = treaty<App>(origin, { fetch: { credentials: 'include' } })
	return {
		async health() {
			const { data, error } = await api.health.get()
			if (error) throw error
			return data.status
		},
		async currentUser() {
			const { data, error } = await api.api.v1.me.get()
			if (error) {
				if (error.status === 401) return null
				throw error
			}
			return data.user
		},
	}
}
