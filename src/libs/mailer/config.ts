export function resendConfig() {
	const apiKey = process.env.RESEND_API_KEY?.trim()
	const from = process.env.RESEND_FROM?.trim()
	if (!apiKey || !from) throw new Error('RESEND_API_KEY and RESEND_FROM are required in production')
	return { apiKey, from }
}
