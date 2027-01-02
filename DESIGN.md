# Architecture

This template is one Bun API with Elysia 2 RC, Better Auth, and PostgreSQL through Drizzle. Keep it small: features share the database and do not need separate services or generic repository layers.

## Structure

- `src/app.ts` composes routes and plugins; `src/index.ts` starts the server.
- `src/routes/<feature>/index.ts` handles HTTP, `model.ts` defines public schemas, and `service.ts` owns business operations and transactions.
- `src/plugins/` holds HTTP lifecycle behavior. `src/libs/` holds shared code and clients; the shared pagination schema is used by both list endpoints.
- Responses expose explicit public fields. Database schemas are separate from the API contract.

## Follow a request

Use `PATCH /api/v1/users/:id/role` to trace a write. The body is `{"role":"admin"}`. The caller can supply an `Idempotency-Key` header for safe retries.

1. [The entry point](src/index.ts) starts the configured workers and listener. [The app](src/app.ts) composes shared plugins before the routes. The [client address plugin](src/plugins/client-address.ts) supplies the rate limiter with the verified peer address.
2. [The users route](src/routes/users/index.ts) declares [schemas](src/routes/users/model.ts) for the target ID, headers, body and public result. Invalid input returns 422. The [session guard](src/plugins/auth.ts) resolves the user through Better Auth. An anonymous caller receives 401 and a non-admin receives 403.
3. [The service](src/routes/users/service.ts) receives the actor ID from that session. It locks the target row and records the previous role through the [audit writer](src/libs/audit/service.ts). A conflicting retry or a forbidden last-admin demotion returns 409. A successful transaction commits both the change and its audit event.
4. The response exposes only `id` and `role`. The chained app type gives [Eden](examples/README.md#eden-client) the client contract. The [OpenAPI plugin](src/plugins/openapi.ts) publishes the schemas and error descriptions.

Read the [HTTP audit test](test/integration/audit.test.ts) alongside the [concurrency tests](test/integration/hardening.test.ts). For a resource where access depends on ownership, see [Projects](examples/README.md#projects).

## Identity and audit

Better Auth owns passwords and cookie sessions. Roles are defined in code. Protected application routes use the shared guards; the audit guard checks the role's `audit:read` permission. Built-in Better Auth admin HTTP endpoints are disabled. A [one-off command](docs/DEPLOYMENT.md#first-administrator) creates the first admin from a verified account. PostgreSQL transaction advisory locks serialize bootstrap and demotion checks across API instances.

Role updates lock the target row, update it, and insert the audit event in one transaction. The audit writer requires that transaction explicitly. An optional role-change key is hashed with the actor and operation. A unique constraint on the audit event prevents a replay from repeating the update. Audit events are separate from request logs; append-only behavior is an application convention, not a database permission guarantee.

`auth.config.ts` remains separate from runtime auth configuration because the schema-generation CLI must not import Bun-only database code. Keep its schema-affecting options aligned with the runtime.

## Compatibility and operations

The manifest and lockfile define the supported versions. Preserve Elysia chaining for typed clients. The OpenAPI plugin contains a tested RC workaround that restores error documentation alongside response schemas; remove it only after an upgrade makes its regression test pass without it.

The client-address plugin resolves a single IP for both in-memory limiters. It accepts X-Real-IP only from explicitly trusted peers and replaces the internal header before authentication. Development logs mail and tests capture it in memory. Production enqueues encrypted verification and password-reset mail in PostgreSQL. A pg-boss worker calls Resend, either separately (default) or embedded in the API. Only processes running a worker load Resend credentials. Only the migration command and guarded test setup install the queue schema. The Better Auth write and enqueue are separate operations, so an enqueue failure can require a new verification or reset request. The server entry point drains HTTP requests before closing the database on SIGTERM or SIGINT.

Unit tests run without PostgreSQL. Integration tests and the combined suite use a guarded, disposable database reset. The real-network rate-limit test complements in-process HTTP tests because peer addresses require a listening server.

See [development](docs/DEVELOPMENT.md), [deployment](docs/DEPLOYMENT.md) and [project conventions](AGENTS.md).
