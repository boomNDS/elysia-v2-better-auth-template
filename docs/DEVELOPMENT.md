# Development

## Optional agent skills

Run `bunx skills install --frozen-lockfile -a codex` from the repository root to restore the Elysia, Better Auth and PostgreSQL skills. The PostgreSQL guidance works with the standard PostgreSQL 18 container. Git ignores installed files under `.agents/skills/`. Commit `skills-lock.json` when updating skills.

## Add a route

Create a feature in `src/routes/<feature>/` and register it in [the app](../src/app.ts). Keep schemas in `model.ts` and add `service.ts` when the feature needs business logic or a transaction.

Start with the [official feature walkthrough](https://next.elysiajs.com/essential/best-practice/). This project uses the Elysia 2 RC form `.get(path, options, handler)`. Keep the route chain intact so Eden can infer the API.

- **Public endpoint** - [Health and readiness](../src/routes/meta/index.ts) show a simple response and a dependency check. [Their tests](../test/unit/meta.test.ts) use [Elysia’s in-process testing pattern](https://next.elysiajs.com/patterns/unit-test/).
- **Protected endpoint** - Follow `GET /api/v1/users` from the [route and admin guard](../src/routes/users/index.ts) through the [query and response schemas](../src/routes/users/model.ts) to the [paginated query](../src/routes/users/service.ts). The service receives validated data and has no HTTP context.
- **Authentication** - The [auth plugin](../src/plugins/auth.ts) mounts the [Better Auth handler](https://next.elysiajs.com/integrations/better-auth/) and provides session guards for application routes.

## Roles and audit events

Use [Role](../src/libs/auth/role.ts) for permissions and role changes. If you regenerate the Better Auth schema, retain `.$type<Role>()` on the nullable role column. Add new audit targets to [AuditEntityType](../src/libs/audit/entity-type.ts) before writing events. For example, `AuditEntityType.USER` identifies the affected user even when the actor is an admin.

Both columns remain PostgreSQL text. TypeScript checks application writes, and TypeBox validates role changes over HTTP. Audit responses keep the original strings so historical events remain readable.

### Add a role and permissions

For example, give an auditor permission to read audit events while keeping user management admin-only. This example is optional. The template ships with `user` and `admin`.

1. Add the new value to [role.ts](../src/libs/auth/role.ts). Keep the existing type alias.

   ```ts
   export const Role = { USER: 'user', ADMIN: 'admin', AUDITOR: 'auditor' } as const
   ```

2. In [permissions.ts](../src/libs/auth/permissions.ts), reuse the existing `audit` statement. Replace the final role map with the following code. Keep the existing `user` and `admin` definitions.

   ```ts
   export const auditor = ac.newRole({ audit: ['read'] })

   export const roles = {
     [Role.USER]: user,
     [Role.ADMIN]: admin,
     [Role.AUDITOR]: auditor,
   } as const
   ```

3. The [audit route](../src/routes/audit/index.ts) already uses `requireAuditRead`. It checks the signed-in user's role against this map. Keep `requireAdmin` on user management routes. The [role request schema](../src/routes/users/model.ts) accepts the new value through `Type.Enum(Role)`. Adding a value to this text column requires no migration.
4. As an admin, send `PATCH /api/v1/users/:id/role` with `{"role":"auditor"}` for an existing test account. Use the audited route for assignments. Keep Better Auth's built-in admin endpoints disabled. An auditor cannot replace the last active admin.

To add a **new permission**, declare the resource and allowed actions in `statement` before calling `createAccessControl`. For example, add `reports: ['read', 'export']`. Grant only `reports: ['read']` to the auditor and explicitly grant both actions to the admin if needed. `adminAc.statements` covers Better Auth's built-in permissions only.

For a new reports route, follow [requireAuditRead](../src/plugins/auth.ts). Check the session and reject unknown roles before calling `roles[role as Role].authorize({ reports: ['read'] }).success`. Install `authGuard` on the feature and attach the permission check with `beforeHandle`. Check `export` separately on the export route. Document 401 and 403 responses in [OpenAPI details](../src/libs/openapi-details.ts).

Extend the [role tests](../test/unit/domain-values.test.ts) and [audit HTTP tests](../test/integration/audit.test.ts). Verify the auditor gets 200 on audit reads and 403 on user listings and role changes. Check that anonymous requests get 401, regular users still get 403 on audit reads and the assignment creates one audit event. Update the README access table and run the [test suites](../README.md#commands-and-tests).

## API reference

See the [endpoint table](../README.md#api-endpoints) or export the application specification with `bun run openapi:export`.

### Response conventions

`GET /api/v1/users` and `GET /api/v1/audit-events` return the same shape. For example, an empty second page looks like this.

```json
{
	"data": [],
	"pagination": { "page": 2, "pageSize": 20, "hasNextPage": false }
}
```

Use `data` in place of the previous `users` property or top-level audit array. Stop when `hasNextPage` is false. The service fetches one extra row to detect the next page and omits it from the response. No total count is calculated.

Both list endpoints accept integer `page` (1–1,000,000) and `pageSize` (1–100), defaulting to 1 and 20. Audit events use descending `(createdAt, id)` ordering and ISO timestamps. Offset pagination can shift as records change.

Single-resource responses keep their endpoint-specific schemas. For example, `/api/v1/me` returns `{ user }` and role changes return `{ id, role }`. Application errors use `application/problem+json`. Better Auth owns the responses under `/api/auth`.

### Password reset

1. Host a reset form on a frontend origin listed in `ALLOWED_ORIGINS`. This API template does not serve that form.
2. POST the following JSON to `/api/auth/request-password-reset`, replacing the example values. Always include `redirectTo`. An email-only request may return 200 even though its link redirects to an error.

   ```json
   { "email": "user@example.com", "redirectTo": "https://app.example.com/reset-password" }
   ```

3. The user opens the emailed link. Better Auth redirects to the form with a single-use `token` query parameter or an `error`. On error, offer a fresh reset request.
4. Read the token, remove it from the address bar and POST `{ token, newPassword }` as JSON to `/api/auth/reset-password`. Keep the token out of logs and analytics. Prompt the user to sign in with their new password.

### Authorization

Better Auth owns sessions. The [shared guards](../src/plugins/auth.ts) enforce access to application routes. User management requires the admin role. Audit reads use `audit: ['read']` from the [role map](../src/libs/auth/permissions.ts). Only admins have that permission by default. Unknown roles fail closed. Built-in Better Auth admin HTTP endpoints, including reads and permission queries, are disabled.

The role endpoint returns `404 NOT_FOUND` for a missing user and `409 LAST_ADMIN` when a demotion would leave no other verified, unbanned administrator. Rejected changes leave no audit event. Invalid inputs return 422 and rate limits return 429.

### Retrying a role change

Send an optional `Idempotency-Key` header with `PATCH /api/v1/users/:id/role`. Use a fresh UUID for each intended change. A retry by the same admin with the same target and role returns the original success without applying the change again. Reusing the key for another role or user returns 409. Keys accept 1–128 letters, digits or `._:-`. The key digest stays valid while its audit event exists. Requests without a key keep their previous behavior.

### Request limits

- Each resolved IP has separate per-process limits of 10 requests per minute for auth paths and 100 for other application paths. Failed requests count. `GET /health` and `GET /ready` each have their own 100 requests per minute per IP, independent of application traffic. Both application and Better Auth limits use the connection peer unless a [trusted proxy](DEPLOYMENT.md#trusted-proxies) supplies a verified client IP.
- Bun rejects oversized HTTP bodies with 413 before routing. Direct uploads bypass that limit.

## Databases

For a custom database, run `bun install --frozen-lockfile`, configure [the connection](CONFIGURATION.md), verify the target and run `bun run db:migrate`. The setup command always targets the local Compose database.

For schema changes, edit `src/libs/db/table.ts`, run `bun run db:generate`, review the SQL and apply it with `bun run db:migrate`. Keep `auth.config.ts` aligned with runtime auth configuration when changing Better Auth fields or plugins. Keep the `auth` CLI pinned to the runtime version. Review output from `bun run auth generate --config ./auth.config.ts --output ./auth-preview.ts` before updating `src/libs/db/auth-schema.ts` and generating migrations. Never rewrite applied migrations.

Compose defaults to 5432 for development and 5433 for disposable tests. See [local port overrides](CONFIGURATION.md#local-compose-ports). To start pgweb, run `docker compose --profile tools up --wait -d pgweb`, then visit `http://localhost:8081` or use your configured `PGWEB_PORT`. Published ports bind to 127.0.0.1. Default credentials are for local development only.

## Local queue dashboard

After `bun run db:migrate`, use Node.js 22.12+ and the installed development dependencies. Run `bun run dashboard` and open [127.0.0.1:8082](http://127.0.0.1:8082) by default. To use a different port, set `DASHBOARD_PORT=18082` in `.env` and restart the dashboard. The [pg-boss dashboard](https://pgboss.io/dashboard) shows the `auth-email` queue, jobs, schedules and worker instances. Local signups use the log mailer, so an empty queue is expected.

The dashboard defaults to the Compose development database on `POSTGRES_PORT` (default 5432). It ignores the API's `DATABASE_URL` to avoid connecting to a deployment accidentally. Set `DASHBOARD_DATABASE_URL` separately to inspect a different local database.

To retry or cancel a job, stop the read-only process and run `bun run dashboard:manage` on the same port. This enables writes for anyone with access to the local endpoint. Keep it private and stop it when finished. The dashboard runs separately from Elysia and has no application session guards. Use the API to enqueue encrypted authentication mail.

## Optional integrations

See the [examples guide](../examples/README.md) for CRUD, Eden and background jobs. The production image excludes `examples/`. To adopt a helper, copy it into `src/libs/`, connect your route and update the corresponding [test import](../test/unit/integrations.test.ts). For webhooks, move `standardwebhooks` from `devDependencies` to `dependencies` in `package.json`, run `bun install` and check the production image.

- [S3-compatible uploads](../examples/storage.ts) - after authorizing a user, call `createUpload(client)` with a server-configured `Bun.S3Client` for a private bucket. Store the returned key with its owner. The PUT URL grants write access for five minutes. Keep it out of logs, configure bucket CORS and verify object size and type before serving it.
- [Incoming webhooks](../examples/webhook.ts) - use `parse: 'none'` on the receiving route and call `await verifyWebhook(request, signingSecret)` with the endpoint's signing secret. It verifies the original bytes, signature and timestamp for Standard Webhooks or Svix headers. Reject verification failures, validate the returned `event`, and deduplicate by provider and `id` in the same transaction as your business change.

### Removing optional features

- **S3 uploads** — Delete `examples/storage.ts` and its URL signing test in `test/unit/integrations.test.ts`. The helper uses Bun's built-in S3 client.
- **Webhooks** — Delete `examples/webhook.ts`, its verification test and the `Webhook` import. Run `bun remove standardwebhooks` unless another feature uses it.
- **Projects** — Remove `examples/projects/` and `test/integration/projects.test.ts`. If no feature uses the project audit type, remove `PROJECT` from `src/libs/audit/entity-type.ts` and adjust the union checks in `test/unit/domain-values.test.ts`.
- **Eden and the audit count job** — Remove `examples/eden-client.ts`, `examples/background-job.ts` and `test/integration/examples.test.ts`. Keep Eden for `test/unit/treaty.test.ts` and pg-boss for production email.
- **All examples** — Follow the steps above, remove `test/unit/integrations.test.ts` when empty, then remove the `examples/` directory and its entry in `tsconfig.json`. Clean up links in the README, architecture guide and docs.
- **Queue dashboard** — Leave it stopped unless needed. To remove it entirely, delete both dashboard scripts in `package.json`, `scripts/dashboard.ts`, and the dashboard-specific checks in `test/unit/config.test.ts`. Remove the dashboard import, function call and dashboard fields from the shared configuration test probe. Keep the database and port validation tests. Run `bun remove @pg-boss/dashboard` and remove dashboard settings from the configuration docs and environment example. Keep `pg-boss` itself because production email depends on it.
- **pgweb** — Leave the Compose `tools` profile disabled to skip the database UI. Removing the service entirely also requires removing its port settings from setup, configuration and the corresponding tests.

After cleanup, run `bun run check` and `bun run test:unit`. Include the updated lockfile when removing dependencies.

## Testing and CI

Run [the local checks](../README.md#commands-and-tests) before opening a pull request. See [project conventions](../AGENTS.md).

Use `bun run test:unit` to skip the database preload. Even a filtered plain `bun test` loads the reset script. CI runs both suites separately, starts the production image with an embedded worker and checks migrations, health, readiness and unauthenticated access. On pull requests, main pushes and Mondays, CI also runs [Bun audit](https://bun.com/docs/pm/cli/audit) on the lockfile including development tools. Run `bun audit` for all severities or `bun audit --prod` for runtime dependencies. [Dependabot](../.github/dependabot.yml) checks Bun, Docker and GitHub Actions weekly on GitHub. Review release candidates, migration compatibility and the Bun pins before merging updates.
