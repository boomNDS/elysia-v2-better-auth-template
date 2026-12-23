# Architecture

This template is one Bun API with Elysia 2 RC, Better Auth, and PostgreSQL through Drizzle. Keep it small: features share the database and do not need separate services or generic repository layers.

## Structure

- `src/app.ts` composes routes and plugins; `src/index.ts` starts the server.
- `src/routes/<feature>/index.ts` handles HTTP, `model.ts` defines public schemas, and `service.ts` owns business operations and transactions.
- `src/plugins/` holds HTTP lifecycle behavior. `src/libs/` holds shared code and clients; the shared pagination schema is used by both list endpoints.
- Responses expose explicit public fields. Database schemas are separate from the API contract.

## Identity and audit

Better Auth owns passwords and cookie sessions. Roles are defined in code. Protected application routes use the shared guards; Better Auth admin mutations remain disabled so role changes use the audited application route.

Role updates lock the target row, update it, and insert the audit event in one transaction. The audit writer requires that transaction explicitly. An optional role-change key is hashed with the actor and operation. A unique constraint on the audit event prevents a replay from repeating the update. Audit events are separate from request logs; append-only behavior is an application convention, not a database permission guarantee.

`auth.config.ts` remains separate from runtime auth configuration because the schema-generation CLI must not import Bun-only database code. Keep its schema-affecting options aligned with the runtime.

## Compatibility and operations

The manifest and lockfile define the supported versions. Preserve Elysia chaining for typed clients. The OpenAPI plugin contains a tested RC workaround that restores error documentation alongside response schemas; remove it only after an upgrade makes its regression test pass without it.

The client-address plugin resolves a single IP for both in-memory limiters. It accepts X-Real-IP only from explicitly trusted peers and replaces the internal header before authentication. Development logs mail and tests capture it in memory. Production enqueues encrypted verification and password-reset mail in PostgreSQL. A pg-boss worker calls Resend, either separately (default) or embedded in the API. Only the migration command and guarded test setup install the queue schema. The Better Auth write and enqueue are separate operations, so an enqueue failure can require a new verification or reset request. The server entry point drains HTTP requests before closing the database on SIGTERM or SIGINT.

Unit tests run without PostgreSQL. Integration tests and the combined suite use a guarded, disposable database reset. The real-network rate-limit test complements in-process HTTP tests because peer addresses require a listening server.

See [README.md](README.md) for setup, commands, limits, and remaining deployment work; [AGENTS.md](AGENTS.md) for development rules; [GLOSSARY.md](GLOSSARY.md) for terminology; and [architecture decisions](docs/adr/) for rationale.
