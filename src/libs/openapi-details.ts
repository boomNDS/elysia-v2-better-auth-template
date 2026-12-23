export const secured = {
	security: [{ sessionCookie: [] }],
	responses: {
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

export const adminOnly = {
	...secured,
	responses: {
		...secured.responses,
		403: {
			description: 'Admin role required',
			content: {
				'application/problem+json': {
					example: {
						type: 'FORBIDDEN',
						code: 'FORBIDDEN',
						status: 403,
						title: 'Forbidden',
						detail: 'admin role required',
					},
				},
			},
		},
	},
}
