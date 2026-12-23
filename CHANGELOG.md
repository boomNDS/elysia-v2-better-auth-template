# Release notes

## 1.0.0 — 2026-12-23

- First packaged template release for Bun 1.5.0, Elysia 2 RC.4 and PostgreSQL 18. Elysia remains a release candidate.
- Includes verified email authentication, audited admin role changes, encrypted pg-boss mail jobs, Docker deployment and [environment configuration](docs/CONFIGURATION.md).
- CI checks the production image against disposable PostgreSQL and scans dependencies on pull requests, main pushes and Mondays. Run `bun run test:docker` and `bun run security:check` locally.
- Fixed development shutdown so Bun exits after draining active requests with hot reload enabled.
- Unit and integration tests now live in separate directories. Use the [test commands](README.md#commands-and-tests).
- Replaced the deprecated Better Auth CLI with `auth` matching the runtime. Reinstall from the frozen lockfile in a clean directory. No additional migration is required for this maintenance pass.

Known limitation: Drizzle Kit pulls in esbuild 0.18.20 through its development tooling. [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) affects the esbuild development server. The template does not start that server. Recheck with `bun audit` when updating Drizzle Kit.
