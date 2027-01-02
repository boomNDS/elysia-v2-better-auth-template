import { HTTPError } from 'elysia'

export class UnauthorizedError extends HTTPError.id('UNAUTHORIZED', 401) {}
export class ForbiddenError extends HTTPError.id('FORBIDDEN', 403) {}
export class NotFoundError extends HTTPError.id('NOT_FOUND', 404) {}
export class IdempotencyConflict extends HTTPError.id('IDEMPOTENCY_CONFLICT', 409) {}
export class RateLimitedError extends HTTPError.id('RATE_LIMITED', 429) {}
export class LastAdminError extends HTTPError.id('LAST_ADMIN', 409) {}
