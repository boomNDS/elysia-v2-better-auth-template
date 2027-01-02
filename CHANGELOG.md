# Release notes

## Unreleased

### Client changes

- **Breaking API change** — Both user and audit lists now return `{ data, pagination }`. Update clients to read `data` and `pagination.hasNextPage`. See [response conventions](docs/DEVELOPMENT.md#response-conventions).
- Built-in Better Auth admin reads and permission queries are disabled. Use the guarded application routes for users and audit events. Audit access now checks the `audit:read` permission, granted to admins by default.
- Role changes return `409 LAST_ADMIN` if demotion would leave no other verified, unbanned admin.
- Failed requests count toward rate limits. Liveness and readiness each have a separate limit of 100 requests per minute per IP per process.

### Setup and deployment

- Run `bun run init` once in a new project to customize the package metadata, lockfile and README. Existing deployments can skip initialization.
- Use [the first-admin command](docs/DEPLOYMENT.md#first-administrator) to promote a verified account when no admin exists. The command records the promotion in the audit log.
- The API can run without Resend credentials in separate worker mode. The standalone and embedded workers still require them.
- Seed accounts now use normalized email addresses. The [password reset guide](docs/DEVELOPMENT.md#password-reset) and tests follow the email link through the frontend redirect.
- Updated Elysia to 2.0.0-rc.14, Eden and OpenAPI to 2.0.0-rc.2, pg-boss to 12.44.1 and its dashboard to 2.1.2. The OpenAPI error response workaround is still required.
- Updated Better Auth and its CLI to 1.7.32, TypeBox to 1.4.13 and Biome to 2.6.12. Install with `bun install --frozen-lockfile`. No new database migration is required.

### Developer tools

- Added a [customization checklist](docs/CUSTOMIZATION.md), a [request walkthrough](DESIGN.md#follow-a-request), and [tested examples](examples/README.md) for owner-only projects, an Eden client and a background job. Export the default API specification with `bun run openapi:export`.
- Moved S3 and webhook helpers to [optional examples](docs/DEVELOPMENT.md#optional-integrations). The webhook package is now a development dependency.

## 1.0.0 - 2026-12-23

- First packaged template release for Bun 1.5.0, Elysia 2 RC.4 and PostgreSQL 18. Elysia remains a release candidate.
- Includes verified email authentication, audited admin role changes, encrypted pg-boss mail jobs, Docker deployment and [environment configuration](docs/CONFIGURATION.md).
- CI checks the production image against disposable PostgreSQL and scans dependencies on pull requests, main pushes and Mondays. Run `bun run test:docker` and `bun run security:check` locally.
- Fixed development shutdown so Bun exits after draining active requests with hot reload enabled.
- Unit and integration tests now live in separate directories. Use the [test commands](README.md#commands-and-tests).
- Replaced the deprecated Better Auth CLI with `auth` matching the runtime. Reinstall from the frozen lockfile in a clean directory. No additional migration is required for this maintenance pass.

Known limitation: Drizzle Kit pulls in esbuild 0.18.20 through its development tooling. [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) affects the esbuild development server. The template does not start that server. Recheck with `bun audit` when updating Drizzle Kit.
