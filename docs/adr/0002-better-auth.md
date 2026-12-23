# Better Auth instead of hand-rolled JWT

Authentication and session management are delegated to Better Auth rather than implemented as custom JWT issuance and validation. Hand-rolled auth means rebuilding sessions, refresh rotation, email verification, and password reset — all security-critical, all easy to get subtly wrong — while Better Auth provides them with an official Elysia integration and an RBAC plugin ecosystem.

## Considered options

- **Custom JWT + refresh tokens** — rejected: security risk and permanent maintenance burden for no gain at this scale.
- **Auth.js** — rejected: Next.js-centric; poor fit for a standalone Elysia API.

## Consequences

- The auth handler is mounted at the app root: mounting under a route prefix 404s (elysiajs/elysia#1806). `basePath` keeps it at `/api/auth/*`.
- With the Drizzle adapter, Better Auth's schema is emitted via the CLI's `generate` command into our Drizzle migrations; Better Auth's own `migrate` command is Kysely-only and unused.
