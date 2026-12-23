# elysia-v2-better-auth-template

![Bun](https://img.shields.io/badge/Bun-black?logo=bun&logoColor=white) ![Elysia](https://img.shields.io/badge/Elysia-2.0.0--rc.4-blue) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white) ![License](https://img.shields.io/badge/license-MIT-green)

A small Elysia 2 + Better Auth + PostgreSQL + Drizzle template, running on Bun.

Includes email/password authentication, cookie sessions, admin roles, audited role changes, CORS, rate limiting, request logging, and OpenAPI docs. Elysia 2 is currently pinned to a release candidate in this project.

[Release notes](CHANGELOG.md) · [Deployment guide](docs/DEPLOYMENT.md) · [Local setup](#setup) · [Queue dashboard](#local-queue-dashboard)

## Start a new project

1. On GitHub, choose **Use this template** if available, or copy the source without local credentials, generated files or `node_modules`. Set `name` and `version` in `package.json`. Better Auth, Pino and OpenAPI use that name, and OpenAPI uses the package version.
2. Match the root workspace name in `bun.lock` to the new package name. Follow [Setup](#setup) with a new secret and a separate database for each project.
3. Add your first feature under `src/routes/<feature>/` and register it in `src/app.ts`. Use [meta](src/routes/meta/) for a public route or [users](src/routes/users/) for a protected route. Add a service when the feature needs business logic or a transaction.

## Elysia 2 examples

Start with the [official feature walkthrough](https://next.elysiajs.com/essential/best-practice/). This project uses the Elysia 2 RC form `.get(path, options, handler)`. Keep the route chain intact so Eden can infer the API.

- **Public endpoint** — [Health and readiness](src/routes/meta/index.ts) show a simple response and a dependency check. [Their tests](test/unit/meta.test.ts) use [Elysia’s in-process testing pattern](https://next.elysiajs.com/patterns/unit-test/).
- **Protected endpoint** — Follow `GET /api/v1/users` from the [route and admin guard](src/routes/users/index.ts) through the [query and response schemas](src/routes/users/model.ts) to the [paginated query](src/routes/users/service.ts). The service receives validated data and has no HTTP context.
- **Authentication** — The [auth plugin](src/plugins/auth.ts) mounts the [Better Auth handler](https://next.elysiajs.com/integrations/better-auth/) and provides session guards for application routes.

## Structure

- `src/app.ts` — Elysia app composition and exported `App` type.
- `src/index.ts` — server startup.
- `src/routes/` — feature modules (`meta`, `users`, `audit`), each with routes, models, and services as needed.
- `src/plugins/` — auth guards, CORS, logging, rate limits, security headers, and OpenAPI.
- `src/libs/auth/` — Better Auth configuration and roles.
- `src/libs/db/` — Bun SQL client and Drizzle schemas.
- `src/libs/audit/` — transactional audit-event writer.
- `src/libs/mailer/` — encrypted pg-boss jobs in production, logs in development and memory in tests.
- `src/worker.ts` — separate production process that delivers queued mail through Resend.
- `src/libs/env.ts` — environment validation.
- `drizzle/` — SQL migrations and snapshots.
- `scripts/` — migrations, seed accounts, and OpenAPI export.
- `test/unit/` and `test/integration/` — isolated tests and PostgreSQL-backed tests.

## Overview / Architecture

- **Framework/runtime:** Elysia 2 on Bun, with TypeBox request and response schemas.
- **Auth:** Better Auth email/password, email verification, cookie sessions, and `user`/`admin` roles.
- **Data:** PostgreSQL 18 through Drizzle ORM and Bun SQL. Better Auth uses the Drizzle adapter.
- **Auditing:** role changes lock the user row and write the update and audit event in one transaction.
- **Logging:** Pino request logs with request IDs.
- **Routing:** application routes under `/api/v1`, Better Auth under `/api/auth`.
- **Docs:** Scalar UI at `/openapi`, generated specification at `/openapi/json`.

```mermaid
flowchart LR
  Client[API client] --> App[Elysia app]
  App --> Auth[Better Auth]
  App --> Routes[Users and audit routes]
  Auth --> Drizzle[Drizzle ORM]
  Routes --> Drizzle
  Drizzle --> Postgres[(PostgreSQL)]
  Auth -->|production| Queue[pg-boss]
  Queue --> Postgres
  Queue --> Worker[Mail worker] --> Resend
  App --> Docs[OpenAPI / Scalar]
```

See [DESIGN.md](DESIGN.md) for architecture decisions and [the audit](docs/AUDIT.md) for historical findings and follow-up status.

## Features

- Email/password signup, verification, sign-in, and session management.
- Shared authentication and admin guards.
- Paginated user and audit-event lists, with audited role updates.
- CORS, security headers, in-memory rate limiting, and structured logging.
- Application errors using `application/problem+json`; Better Auth keeps its own error format.
- Docker Compose databases, migration scripts, and optional development seed accounts.
- Bun tests, Eden Treaty contract checks, Biome, TypeScript, and GitHub Actions.

## Setup

Install Bun and Docker with Compose support. Use Bun 1.5.0 (`asdf install bun` with the Bun plugin). Check `bun --version` if you also have a standalone installation. Keep `.tool-versions` and the `packageManager` field used by CI in sync.

1. Prepare the default local Compose database and dependencies.

   ```sh
   bun run setup
   ```

   Setup installs the frozen lockfile, starts PostgreSQL on 127.0.0.1:5432, checks its cluster identity, creates a local secret only if `.env` is absent, and applies migrations. It preserves an existing `.env` and never seeds users. For a custom database, use `bun install --frozen-lockfile`, configure your environment, verify the target and run `bun run db:migrate` manually.

2. Review [all environment settings and defaults](docs/CONFIGURATION.md) and [the example file](.env.example).

3. Optionally seed local users.

   ```bash
   bun run db:seed
   ```

   See [local credentials and overrides](docs/CONFIGURATION.md#local-tools). Seeding creates verified users and skips existing emails.

4. Start the API.

   ```bash
   bun run dev
   ```

   Open [API docs](http://localhost:3000/openapi) or check `http://localhost:3000/health`.

## Key endpoints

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

## Commands and tests

| Command                         | Purpose                                               |
| ------------------------------- | ----------------------------------------------------- |
| `bun run setup`                 | Prepare the default local environment                 |
| `bun run test:unit`             | Run database-free tests in test/unit                  |
| `bun run test:integration`      | Run test/integration with PostgreSQL and real sockets |
| `bun run test:docker`           | Build and smoke test with isolated PostgreSQL (Bash)  |
| `bun run security:check`        | Fail on high or critical dependency advisories        |
| `bun run dev`                   | Start with hot reload                                 |
| `bun run start`                 | Start without hot reload; set `NODE_ENV` separately   |
| `bun run worker`                | Run the production email worker                       |
| `bun run dashboard`             | Inspect local pg-boss queues in read-only mode        |
| `bun run dashboard:manage`      | Enable local job and schedule changes                 |
| `bun run check`                 | Biome and TypeScript checks                           |
| `bun run db:generate`           | Generate migrations after schema changes              |
| `bun run db:migrate`            | Apply migrations to the application database          |
| `bun run db:migrate:test`       | Apply migrations to the test database                 |
| `bun run db:seed`               | Create development accounts                           |
| `bun scripts/export-openapi.ts` | Export `openapi.json`                                 |

```bash
bun run check
bun run test:unit
docker compose up --wait -d db-test
bun run test:integration
# Or run both suites together
NODE_ENV=test TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5433/app_test bun test
```

**The integration command and plain `bun test` delete the `public`, `drizzle` and `pgboss` schemas in the test database, including filtered test runs. Use only a disposable database.** The reset and `db:migrate:test` share a guard that requires test mode, a local/Compose host, a separate database name ending in `_test`, and no URL query parameters or fragments. Use credentials restricted to that database.

Use `bun run test:unit` to skip the database preload. Even a filtered plain `bun test` loads the reset script. CI runs both suites separately, starts the production image with an embedded worker and checks migrations, health, readiness and unauthenticated access. On pull requests, main pushes and Mondays, CI also runs [Bun audit](https://bun.com/docs/pm/cli/audit) on the lockfile including development tools. Run `bun audit` for all severities or `bun audit --prod` for runtime dependencies. [Dependabot](.github/dependabot.yml) checks Bun, Docker and GitHub Actions weekly on GitHub. Review release candidates, migration compatibility and the Bun pins before merging updates.

For schema changes, edit `src/libs/db/table.ts`, generate and review migrations, then apply them. Keep `auth.config.ts` aligned with runtime auth configuration when changing Better Auth fields or plugins. Keep the `auth` CLI pinned to the runtime version. Review output from `bun run auth generate --config ./auth.config.ts --output ./auth-preview.ts` before updating `src/libs/db/auth-schema.ts` and generating migrations. Never rewrite applied migrations.

## Notes

- Sign-in requires email verification. Development verification and password-reset messages are printed to logs; test mode uses an in-memory mailer. Production sends both through Resend.
- Browser clients need `credentials: 'include'` and their exact origin in `ALLOWED_ORIGINS`. Changing `PORT` does not update the default allowed origin.
- Better Auth admin mutations are disabled. Use the custom role route so updates are audited. Authentication and session operations are outside that audit trail.
- Application limits are 10 requests/minute for auth paths and 100 for other paths per resolved IP per process. Both application and Better Auth limits use the connection peer unless a [trusted proxy](docs/DEPLOYMENT.md#trusted-proxies) supplies a verified client IP.
- Bun rejects oversized HTTP bodies with 413 before routing. Direct uploads bypass that limit.
- `/ready` checks connectivity, not migration status. OpenAPI includes an RC compatibility fix to preserve documented error responses.
- Compose provides development PostgreSQL on port 5432 and disposable test PostgreSQL on 5433. Optional pgweb: `docker compose --profile tools up --wait -d pgweb`, then visit `http://localhost:8081`. Published ports bind to 127.0.0.1. Default credentials are for local development only.

## Production email

Configure [production credentials and origins](docs/CONFIGURATION.md#production-requirements). Follow the [provider-neutral deployment guide](docs/DEPLOYMENT.md) for VPS, managed service and container instructions. Run migrations once per release. Start `bun run worker` and `bun run start` separately by default, or set `WORKER_MODE=embedded` and run only `bun run start` on an always-on host.

The API waits for PostgreSQL to accept the encrypted job. The [worker](src/worker.ts) sends it through [Resend](https://resend.com/docs/api-reference/emails/send-email) with a five-second timeout. Failed attempts retry up to three times with exponential backoff. Identical requests reuse the same [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Tests intercept the external request locally.

The [queue](src/libs/queue.ts) has a 15-minute pending retention setting and one-hour completed retention. Drain pending mail before rotating `BETTER_AUTH_SECRET` because it protects queued verification and reset links. Restrict database access to trusted services. Monitor worker availability, failed jobs and queue age separately from `/ready`, which only checks database connectivity.

## Optional integrations

These helpers register no public routes and require no configuration until used.

- [S3-compatible uploads](src/libs/storage.ts) — after authorizing a user, call `createUpload(client)` with a server-configured `Bun.S3Client` for a private bucket. Store the returned key with its owner. The PUT URL grants write access for five minutes. Keep it out of logs, configure bucket CORS and verify object size and type before serving it.
- [Incoming webhooks](src/libs/webhook.ts) — use `parse: 'none'` on the receiving route and call `await verifyWebhook(request, signingSecret)` with the endpoint's signing secret. It verifies the original bytes, signature and timestamp for Standard Webhooks or Svix headers. Reject verification failures, validate the returned `event`, and deduplicate by provider and `id` in the same transaction as your business change.

## Local queue dashboard

After `bun run db:migrate`, use Node.js 22.12+ and the installed development dependencies. Run `bun run dashboard` and open [127.0.0.1:8082](http://127.0.0.1:8082). The [pg-boss dashboard](https://pgboss.io/dashboard) shows the `auth-email` queue, jobs, schedules and worker instances. Local signups use the log mailer, so an empty queue is expected.

The dashboard defaults to the Compose development database on port 5432. It ignores the API's `DATABASE_URL` to avoid connecting to a deployment accidentally. Set `DASHBOARD_DATABASE_URL` separately to inspect a different local database.

To retry or cancel a job, stop the read-only process and run `bun run dashboard:manage` on the same port. This enables writes for anyone with access to the local endpoint. Keep it private and stop it when finished. The dashboard runs separately from Elysia and has no application session guards. Use the API to enqueue encrypted authentication mail.

## Monitoring and shutdown

Start with your hosting platform's log collector, metrics and alerts. Keep `LOG_LEVEL=info` for request counts and latency. Group Pino request logs by method, route pattern and status. Use `requestId` to investigate individual requests.

- Probe `/health` for liveness and `/ready` for database readiness. Route traffic only to ready instances. Alert on sustained readiness failures.
- Track traffic, 5xx rate, p95 `durationMs`, CPU, memory and database connection usage. Set thresholds from your normal traffic and latency budget.
- Alert on repeated `email delivery failed` logs and any `shutdown timed out` or `shutdown failed` event. Check Resend separately for bounces after acceptance.

On SIGTERM or SIGINT the server stops accepting requests, drains active requests and closes PostgreSQL. The worker drains active deliveries with a 12-second timeout. Both processes have a 15-second shutdown deadline. Give the host a longer termination grace period, for example 30 seconds.

Keep product-specific features such as payments, tenants, and application-specific schedules in the consuming project.

## Contributing

Keep changes small and test new behavior before implementation. Run the checks and tests above before opening a PR. See [AGENTS.md](AGENTS.md) for project conventions and [recommended skills](docs/AGENT-SKILLS.md) for coding-agent setup.

## References

- [Elysia 2 documentation](https://next.elysiajs.com/)
- [Better Auth documentation](https://www.better-auth.com/docs/introduction)
- [Drizzle documentation](https://orm.drizzle.team/docs/overview)
- [Bun documentation](https://bun.sh/docs)

## License

[MIT](LICENSE) © 2026 elysia-v2-better-auth-template contributors.
