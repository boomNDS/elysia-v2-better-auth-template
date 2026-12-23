# Template review — 2026-12-21

This review covered setup, application configuration, database scripts, authentication, public response contracts and local services.

| Finding                                                                                 | Change                                                                                                                                |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Renaming the package left the template name in authentication, logs and API docs.       | Better Auth, Pino and OpenAPI read the package name. OpenAPI also reads the version.                                                  |
| The development seed could create a verified admin on a remote database.                | Seeding checks development mode and the database host before the first query. Use a dedicated development database even on localhost. |
| Production logged verification and password-reset links.                                | Production requires Resend and sends mail without logging the message. Development still logs messages.                               |
| Test migrations did not check their destination.                                        | The test migration command uses the same target guard as test setup.                                                                  |
| Compose published local services on every interface.                                    | PostgreSQL and pgweb bind to IPv4 loopback on the host.                                                                               |
| Local and CI runtime versions could differ, and scripts were outside TypeScript checks. | The project pins Bun 1.5.0 and type-checks scripts and both tool configurations.                                                      |

Keep the existing route structure, transaction boundaries, role locks and Elysia RC workaround. The [setup guide](../README.md#start-a-new-project) covers reuse. Before deployment, configure mail and review proxy limits. The [1.0.0 pass](../CHANGELOG.md) aligned the auth CLI and runtime and verified that schema generation produces no migration.

Verification covered the frozen install, static checks, Compose configuration, a project rename and database-independent tests. Follow-up checks on Bun 1.5.0 covered PostgreSQL integration, real network peers, shutdown signals and the Resend HTTP contract. Live email delivery remains unverified.

# Code audit — 2026-11-15

What this repo does: A Bun HTTP API starter using Elysia 2 RC, Better Auth, PostgreSQL, and Drizzle. It provides cookie authentication, static roles, and an audited role-change route. Assumed load: one API process serving multiple users, with occasional concurrent admin requests.

## Follow-up implementation

The selected fixes are implemented. Original findings below are retained as the audit record.

- Findings **3–7 resolved**: rate limits use the actual connection peer (forwarded headers ignored); built-in admin mutations are disabled; `/openapi` has a scoped policy; users have stable pagination (20 by default, maximum 100); role changes lock the target row before reading its previous role.
- Added regression coverage for spoofed headers, distinct IPv4/IPv6 clients, disabled admin mutations, pagination validation, docs resources, and two database transactions contending for one user row.
- Follow-up validation: **28 tests passed, 0 failed, 149 assertions**; `bun run check` passed. Chromium rendered the API docs with no console or page errors.
- Findings **1–2 addressed in the second follow-up**: production rejects missing, short, whitespace-only, and known development secrets; test resets require test mode and a separate, locally hosted `_test` database with no URL overrides. Keep test credentials restricted to that database.
- The second follow-up adds success-response schemas, deterministic audit pagination and its index migration, while preserving error documentation under the Elysia 2 RC OpenAPI plugin.
- Latest validation: **34 tests passed, 0 failed, 194 assertions**; `bun run check` passed. The index migration was applied to the disposable test database only; existing development/deployment databases need `bun run db:migrate`.
- Reverse-proxy deployments currently share the proxy connection's rate-limit bucket. Per-client ingress limits or explicit trusted-proxy support are still required for those deployments.

## Original audit

Application behavior was unchanged during the initial audit; the follow-up above records later fixes.

## Must fix

1. **Production accepts a public fallback auth secret** (`src/libs/env.ts:33`).
   - **What this is:** The environment loader supplies Better Auth's signing secret.
   - **Problem:** Missing `BETTER_AUTH_SECRET` selects a hardcoded value even with `NODE_ENV=production`. Its length passes validation.
   - **Fix:** Reject missing or known development secrets in production and test that startup fails in those cases.
   - **If we skip it:** A deployment can silently use a publicly known signing secret.

2. **Test startup can erase the wrong database** (`test/setup.ts:5`).
   - **What this is:** Every test invocation preloads a schema reset and migration.
   - **Problem:** Whatever database `TEST_DATABASE_URL` names receives `DROP SCHEMA ... CASCADE`, without checking that it is disposable. An accidentally copied development or production URL destroys its schemas.
   - **Fix:** Require an explicit disposable-test database identity and reject a target matching the application database before opening the reset connection. Use credentials limited to that test database.
   - **If we skip it:** A configuration mistake becomes permanent data loss.

3. **Clients control the rate-limit identity** (`src/plugins/rate-limit.ts:17`, `:30`).
   - **What this is:** Both request limits group traffic by forwarded IP headers.
   - **Problem:** A direct caller can rotate `x-forwarded-for` to obtain a fresh bucket. Callers without either forwarded header all share `anonymous`, so separate users can exhaust one another's quota.
   - **Fix:** Use the connection's peer address by default. Trust forwarded headers only from configured ingress proxies that sanitize them; test spoofed headers and distinct peers.
   - **If we skip it:** The application limiter can be bypassed, while ordinary users can receive unrelated 429 responses. A focused probe accepted all 12 auth-path requests with rotating headers despite the configured limit of 10.

4. **Role changes have an unaudited alternate endpoint** (`src/libs/auth/better-auth.ts:36`, `src/plugins/auth.ts:6`).
   - **What this is:** The mounted Better Auth admin plugin exposes its own admin API alongside the custom role route.
   - **Problem:** The installed plugin's `/api/auth/admin/set-role` handler updates users directly. It does not call `setUserRole` or `recordAuditEvent`; an authorized admin can change a role without an `audit_events` row.
   - **Fix:** Disable unused admin mutation endpoints or ensure every exposed mutation passes through an audited path. Add a regression test for the built-in role endpoint, not only the custom PATCH route.
   - **If we skip it:** The audit list cannot reliably answer who changed a user's access. This finding comes from tracing the mounted plugin and its installed handler; the alternate endpoint was not executed in this audit.

5. **The security policy blocks the API documentation UI** (`src/plugins/security-headers.ts:10`, `src/plugins/openapi.ts:4`).
   - **What this is:** A global Content Security Policy controls which browser resources may load.
   - **Problem:** `/openapi` receives `default-src 'none'`, but its Scalar HTML requires scripts, including a CDN script. A 200 response does not make that page usable in a browser.
   - **Fix:** Give the docs route a narrowly scoped policy allowing the resources it actually uses, keeping the restrictive API policy elsewhere. Add a browser rendering check.
   - **If we skip it:** Developers get a blocked or nonfunctional docs page. The audit confirmed the response policy and script-bearing HTML; `/openapi/json` remains available.

## Should fix

6. **The user list reads the entire table** (`src/routes/users/index.ts:20`).
   - **What this is:** The admin user-list endpoint returns user summaries.
   - **Problem:** There is no limit, pagination, or stable ordering. As the user table grows, every request allocates and serializes every row.
   - **Fix:** Add validated pagination with a capped page size and deterministic ordering, and test that requests cannot exceed the cap.
   - **If we skip it:** Admin requests grow slower and consume increasing database, API memory, and network resources.

7. **Concurrent role changes can record the wrong previous role** (`src/routes/users/service.ts:18`).
   - **What this is:** The service reads the current role, changes it, then writes `{ from, to }` in a transaction.
   - **Problem:** Two transactions can both read `user` before either updates. If one promotes to `admin` and the other then demotes to `user`, the second event can claim `user → user`, losing the actual `admin → user` transition.
   - **Fix:** Lock the target row during the initial read, or use an equivalent concurrency-safe update strategy. Add a concurrent-update test against PostgreSQL.
   - **If we skip it:** The writes remain transactional, but audit metadata can be inaccurate. This is a code-level concurrency finding; it was not reproduced with a concurrent load test.

## Verification and limits

- `bun run check`: passed (Biome checked 56 files; TypeScript passed).
- `NODE_ENV=test TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5433/app_test bun test`: **22 passed, 0 failed, 95 assertions** on Bun 1.4.2 with the local PostgreSQL 18 test container. The initial sandboxed attempt could not connect; the permitted rerun passed.
- Focused in-process probes confirmed the rate-limit header bypass and the docs response's restrictive policy plus required scripts.
- Reviewed application source, scripts, migrations, tests, Compose/CI configuration, and design documents. Also traced the relevant installed Better Auth and OpenAPI handlers.
- Production email delivery and an application Dockerfile are explicitly deferred features. The current mailer logs full verification/reset URLs in non-test environments; do not deploy that development mailer as a production provider.
- Existing tests do not cover destructive-reset safeguards, production secret enforcement, the alternate admin audit path, browser docs rendering, or concurrent role changes.

Verdict: The basic flows pass their tests, but fix production secret validation, destructive test safeguards, rate-limit identity, and audit coverage before deployment.

Not checked: Live deployment, browser execution, dependency vulnerability scanning, schema regeneration, production email delivery, and sustained or concurrent load. This workspace has no Git metadata, so no history or diff against a previous commit was available.
