# Target Elysia 2 RC instead of stable 1.4

The template is built against Elysia 2 (`2.0.0-rc.x`) even though 1.4.x is the current stable. Elysia 1.4 receives security fixes only, and 2.0 is a full rewrite with new idioms (`derive` replaces `resolve`, schema-before-handler routes, RFC 9457 error responses); starting a brand-new template on 1.4 would make it outdated on arrival. We pin exact framework RC versions and keep compatibility workarounds small and covered by tests. See DESIGN.md for the current architecture and package.json for dependency versions.

## Consequences

- Installs must use exact pins and the `@elysia/*` scope: `latest` dist-tags still resolve to the 1.4-compatible plugin line.
- Better Auth's documented Elysia integration uses the removed `macro`/`resolve` API and must be ported to `derive`, then verified with a real smoke test.
- When Elysia 2 reaches stable, the matrix is re-checked and local replacements (security headers, logger wiring) are candidates for swap-back.
