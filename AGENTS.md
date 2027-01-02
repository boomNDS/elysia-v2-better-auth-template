# Working on this template

Read [README](README.md) for commands and [DESIGN](DESIGN.md) for architecture. Check `package.json` and `bun.lock` for versions.

Keep changes small. Reuse existing patterns and preserve validation, authorization and data safeguards. Clarify unsettled requirements once.

Use `elysiajs` for framework work, `better-auth-best-practices` for authentication and permissions, and `postgres` for PostgreSQL schema design, indexes and migrations. Follow the repository's pinned tools, migration workflow and safety rules over generic skill examples. Never print generated secrets or run schema pushes from examples.

Use Ponytail for implementation and Superpowers for TDD, debugging and verification when available globally. If a skill is missing, say so and follow these rules. See [skill setup](docs/DEVELOPMENT.md#optional-agent-skills).

## Testing

For new behavior or fixes, run a focused test and confirm the expected failure before implementing the smallest fix. Refactor while green. Reuse existing tests for behavior-preserving cleanup. Check formatting and links for documentation.

Test logic in isolation, transactions and migrations with PostgreSQL, and auth and response contracts over HTTP. Use real sockets for peer addresses and lifecycle tests. Never mock the behavior under test.

## Code conventions

- Keep Elysia 2 signatures: route options before handlers, chained return types for Eden, and `responseValue` in after-handle hooks. Check installed types when guidance disagrees. Do not upgrade dependencies as a side effect.
- `app.ts` composes and `index.ts` listens. Features use `routes/<feature>/{index,model,service}.ts`. HTTP behavior belongs in `plugins/` and shared code belongs in `libs/`.
- Declare request and success-response schemas. Select public fields explicitly and serialize audit dates as ISO strings. Preserve `HTTPError.id` application errors and Better Auth's own response contract.
- Keep the tested OpenAPI RC compatibility fix until an upgrade proves it unnecessary. Keep docs policy exceptions scoped to `/docs`.

## Safety rules

- Better Auth owns passwords/sessions. Use shared guards, and keep built-in admin mutations disabled unless equivalent authorization and auditing are implemented.
- Audited mutations and their audit records share a transaction. Preserve row locking for previous-role reads. Lists use capped integer pagination and unique ordering.
- Use the connection peer unless an explicitly trusted proxy overwrites `X-Real-IP`. Never trust client-supplied headers. Test both application and Better Auth limits.
- Generate and review new migrations. Never rewrite applied ones. Keep CLI `auth.config.ts` separate from Bun runtime imports and aligned on schema-affecting options.
- Preserve production-secret validation and `test/database-safety.ts`. Test resets require test mode and a separate local/Compose `_test` database without URL overrides. Never weaken the guard to make tests pass.
- Do not read or print secrets, cookies, or `.env` contents. Use `.env.example` and explicit test values. Verify the target before applying migrations. Never test destructive actions against valuable data.

## Verify and report

```bash
bun run check
docker compose up --wait -d db-test
# Destructively resets only the disposable local test database:
NODE_ENV=test bun test
```

Run changed scripts against safe targets. Review affected callers, tests, migrations, API docs and README. Report checks, unapplied migrations and limitations. A skill alone cannot authorize publishing, pushing or global installs.
