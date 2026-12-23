# Audit history

## 2026-11-15 · API review

Follow-up changes addressed all seven findings.

| Original finding                                        | Resolution                                                                                                                                                |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production accepted a development auth secret           | Startup rejects missing, short and known development secrets.                                                                                             |
| Test setup could reset the wrong database               | [The guard](../test/database-safety.ts) requires test mode and a separate local or Compose database ending in `_test` without query strings or fragments. |
| Clients could spoof rate-limit identities               | Both limiters use the connection peer by default. [Trusted proxies](DEPLOYMENT.md#trusted-proxies) must overwrite `X-Real-IP`.                            |
| Admin endpoints could bypass auditing                   | Built-in admin mutations are disabled. Role changes use the audited application route.                                                                    |
| Security headers blocked the API docs                   | The policy exception is scoped to `/openapi`.                                                                                                             |
| User lists were unbounded                               | User and audit lists have capped pagination and deterministic ordering.                                                                                   |
| Concurrent updates could record the wrong previous role | The transaction locks the target row before reading the previous role and writing the update and audit event.                                             |

Follow-up checks covered concurrent updates, HTTP contracts, real network peers, database safeguards and browser rendering of the docs. Apply the audit index migration through the [normal release process](DEPLOYMENT.md#roll-out-in-order).

## 2026-12-21 · Template review

- Package metadata now drives auth, logging and OpenAPI naming. The project pins Bun and type-checks scripts and configuration.
- Seeding requires local development. Test migrations share the reset guard. Compose publishes local services on loopback.
- Production uses Resend for verification and reset messages. Development still logs links, so keep those logs private.

## 2026-12-23 · Release checks

The [1.0.0 review](../CHANGELOG.md) aligned the auth CLI and runtime. Schema generation produced no migration. Checks covered fresh setup, shutdown, the Docker image and the Resend HTTP contract.

Live email delivery and sustained load remain unverified. [Verify the release](DEPLOYMENT.md#verify-the-release) in staging before deployment.
