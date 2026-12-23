import type { S3Client } from 'bun'

// Call after authorization. The caller stores the key and controls access to the private bucket.
export function createUpload(client: S3Client) {
	const key = crypto.randomUUID()
	return { key, url: client.presign(key, { method: 'PUT', expiresIn: 300 }) }
}
