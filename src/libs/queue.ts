import { PgBoss } from 'pg-boss'

export const mailQueue = 'auth-email'
export const mailKey = (secret: string) => `${mailQueue}:${secret}`

export function queueClient(
	connectionString: string,
	role: 'migration' | 'producer' | 'worker',
	max: number,
) {
	const boss = new PgBoss({
		connectionString,
		migrate: role === 'migration',
		supervise: role === 'worker',
		schedule: role === 'worker',
		max,
	})
	boss.on('error', () => console.error('pg-boss client error', role))
	return boss
}

export async function migrateQueue(url: string, max: number) {
	const boss = queueClient(url, 'migration', max)
	try {
		await boss.start()
		await boss.createQueue(mailQueue, {
			retryLimit: 3,
			retryDelay: 2,
			retryBackoff: true,
			expireInSeconds: 30,
			retentionSeconds: 900,
			deleteAfterSeconds: 3600,
		})
	} finally {
		await boss.stop()
	}
}
