// This reset is intentionally limited to disposable local/Compose databases.
export function assertTestDatabase(testUrl: string, applicationUrl: string, nodeEnv?: string) {
	const refuse = () => {
		throw new Error(
			'Refusing test database reset: use NODE_ENV=test and a separate local database ending in _test, without URL query parameters',
		)
	}
	let target: URL
	let application: URL
	try {
		target = new URL(testUrl)
		application = new URL(applicationUrl)
	} catch {
		return refuse()
	}
	let name: string
	let applicationName: string
	try {
		name = decodeURIComponent(target.pathname.slice(1))
		applicationName = decodeURIComponent(application.pathname.slice(1))
	} catch {
		return refuse()
	}
	if (
		nodeEnv !== 'test' ||
		!['postgres:', 'postgresql:'].includes(target.protocol) ||
		!['localhost', '127.0.0.1', '[::1]', 'db-test'].includes(target.hostname) ||
		!/^[a-zA-Z0-9_]+_test$/.test(name) ||
		name === applicationName ||
		target.search ||
		target.hash
	)
		refuse()
}
