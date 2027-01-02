export const limited = { responses: { 429: { description: 'Too many requests' } } }

export const secured = {
	security: [{ sessionCookie: [] }],
	responses: {
		...limited.responses,
		401: {
			description: 'Authentication required',
			content: {
				'application/problem+json': {
					example: {
						type: 'UNAUTHORIZED',
						code: 'UNAUTHORIZED',
						status: 401,
						title: 'Unauthorized',
						detail: 'authentication required',
					},
				},
			},
		},
	},
}

function restricted(message: string) {
	return {
		...secured,
		responses: {
			...secured.responses,
			422: { description: 'Request validation failed' },
			403: {
				description: message,
				content: {
					'application/problem+json': {
						example: {
							type: 'FORBIDDEN',
							code: 'FORBIDDEN',
							status: 403,
							title: 'Forbidden',
							detail: message,
						},
					},
				},
			},
		},
	}
}
export const adminOnly = restricted('admin role required')
export const auditRead = restricted('audit read permission required')
