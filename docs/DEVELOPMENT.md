# Development

## Add a route

Create a feature in `src/routes/<feature>/` and register it in [the app](../src/app.ts). Keep schemas in `model.ts` and add `service.ts` when the feature needs business logic or a transaction.

Start with the [official feature walkthrough](https://next.elysiajs.com/essential/best-practice/). This project uses the Elysia 2 RC form `.get(path, options, handler)`. Keep the route chain intact so Eden can infer the API.

- **Public endpoint** - [Health and readiness](../src/routes/meta/index.ts) show a simple response and a dependency check. [Their tests](../test/unit/meta.test.ts) use [Elysia’s in-process testing pattern](https://next.elysiajs.com/patterns/unit-test/).
- **Protected endpoint** - Follow `GET /api/v1/users` from the [route and admin guard](../src/routes/users/index.ts) through the [query and response schemas](../src/routes/users/model.ts) to the [paginated query](../src/routes/users/service.ts). The service receives validated data and has no HTTP context.
- **Authentication** - The [auth plugin](../src/plugins/auth.ts) mounts the [Better Auth handler](https://next.elysiajs.com/integrations/better-auth/) and provides session guards for application routes.

## API reference

Open [Scalar](http://localhost:3000/openapi) or export the application specification with `bun scripts/export-openapi.ts`. Better Auth handles sessions under `/api/auth`. Browser clients need `credentials: 'include'` and an exact origin in `ALLOWED_ORIGINS`.

| Method | Path                      | Access / purpose                                     |
| ------ | ------------------------- | ---------------------------------------------------- |
| POST   | `/api/auth/sign-up/email` | Register with `name`, `email`, and `password`        |
| POST   | `/api/auth/sign-in/email` | Sign in with `email` and `password`                  |
| POST   | `/api/auth/sign-out`      | End a session                                        |
| GET    | `/api/auth/get-session`   | Read the current session                             |
| GET    | `/api/v1/me`              | Signed-in user                                       |
| GET    | `/api/v1/users`           | Admin; list users                                    |
| PATCH  | `/api/v1/users/:id/role`  | Admin; body: `{"role":"admin"}` or `{"role":"user"}` |
| GET    | `/api/v1/audit-events`    | Admin; list audit events                             |
| GET    | `/health`                 | Public process liveness                              |
| GET    | `/ready`                  | Public database connectivity; 503 when unavailable   |
| GET    | `/openapi`                | Scalar documentation UI                              |
| GET    | `/openapi/json`           | Application OpenAPI specification                    |

Both list endpoints accept integer `page` (1–1,000,000) and `pageSize` (1–100), defaulting to 1 and 20. Audit events use descending `(createdAt, id)` ordering and ISO timestamps. Offset pagination can shift as records change.

### Retrying a role change

Send an optional `Idempotency-Key` header with `PATCH /api/v1/users/:id/role`. Use a fresh UUID for each intended change. A retry by the same admin with the same target and role returns the original success without applying the change again. Reusing the key for another role or user returns 409. Keys accept 1–128 letters, digits or `._:-`. The key digest stays valid while its audit event exists. Requests without a key keep their previous behavior.

### Request limits

- Application limits are 10 requests/minute for auth paths and 100 for other paths per resolved IP per process. Both application and Better Auth limits use the connection peer unless a [trusted proxy](DEPLOYMENT.md#trusted-proxies) supplies a verified client IP.
- Bun rejects oversized HTTP bodies with 413 before routing. Direct uploads bypass that limit.

## Databases

For a custom database, run `bun install --frozen-lockfile`, configure [the connection](CONFIGURATION.md), verify the target and run `bun run db:migrate`. The setup command always targets the local Compose database.

For schema changes, edit `src/libs/db/table.ts`, run `bun run db:generate`, review the SQL and apply it with `bun run db:migrate`. Keep `auth.config.ts` aligned with runtime auth configuration when changing Better Auth fields or plugins. Keep the `auth` CLI pinned to the runtime version. Review output from `bun run auth generate --config ./auth.config.ts --output ./auth-preview.ts` before updating `src/libs/db/auth-schema.ts` and generating migrations. Never rewrite applied migrations.

Compose provides development PostgreSQL on port 5432 and disposable test PostgreSQL on 5433. To start pgweb, run `docker compose --profile tools up --wait -d pgweb`, then visit `http://localhost:8081`. Published ports bind to 127.0.0.1. Default credentials are for local development only.

## Local queue dashboard

After `bun run db:migrate`, use Node.js 22.12+ and the installed development dependencies. Run `bun run dashboard` and open [127.0.0.1:8082](http://127.0.0.1:8082). The [pg-boss dashboard](https://pgboss.io/dashboard) shows the `auth-email` queue, jobs, schedules and worker instances. Local signups use the log mailer, so an empty queue is expected.

The dashboard defaults to the Compose development database on port 5432. It ignores the API's `DATABASE_URL` to avoid connecting to a deployment accidentally. Set `DASHBOARD_DATABASE_URL` separately to inspect a different local database.

To retry or cancel a job, stop the read-only process and run `bun run dashboard:manage` on the same port. This enables writes for anyone with access to the local endpoint. Keep it private and stop it when finished. The dashboard runs separately from Elysia and has no application session guards. Use the API to enqueue encrypted authentication mail.

## Optional integrations

These helpers register no public routes and require no configuration until used.

- [S3-compatible uploads](../src/libs/storage.ts) - after authorizing a user, call `createUpload(client)` with a server-configured `Bun.S3Client` for a private bucket. Store the returned key with its owner. The PUT URL grants write access for five minutes. Keep it out of logs, configure bucket CORS and verify object size and type before serving it.
- [Incoming webhooks](../src/libs/webhook.ts) - use `parse: 'none'` on the receiving route and call `await verifyWebhook(request, signingSecret)` with the endpoint's signing secret. It verifies the original bytes, signature and timestamp for Standard Webhooks or Svix headers. Reject verification failures, validate the returned `event`, and deduplicate by provider and `id` in the same transaction as your business change.

## Testing and CI

Run [the local checks](../README.md#commands-and-tests) before opening a pull request. See [project conventions](../AGENTS.md) and [agent setup](AGENT-SKILLS.md).

Use `bun run test:unit` to skip the database preload. Even a filtered plain `bun test` loads the reset script. CI runs both suites separately, starts the production image with an embedded worker and checks migrations, health, readiness and unauthenticated access. On pull requests, main pushes and Mondays, CI also runs [Bun audit](https://bun.com/docs/pm/cli/audit) on the lockfile including development tools. Run `bun audit` for all severities or `bun audit --prod` for runtime dependencies. [Dependabot](../.github/dependabot.yml) checks Bun, Docker and GitHub Actions weekly on GitHub. Review release candidates, migration compatibility and the Bun pins before merging updates.
