# Working on this template

This is a Bun + Elysia 2 RC + Better Auth + PostgreSQL + Drizzle API. Read `README.md` for current behavior and commands, `DESIGN.md` for architecture, and `package.json`/`bun.lock` for versions. `docs/AUDIT.md` preserves historical findings and follow-up status.

## Keep changes small

Use Ponytail's smallest complete change approach. Reuse existing patterns; do not add speculative abstractions, dependencies, or features. Keep validation, authorization, and data-safety checks. Use `GLOSSARY.md` terminology.

Load relevant installed skills: Ponytail for implementation, `elysiajs` for framework work, and Superpowers for TDD, debugging, and verification. Use one requirements workflow only when behavior needs clarification; do not repeat settled questions. Skill choices and installation instructions live in `docs/AGENT-SKILLS.md`. If a skill is unavailable, say so and follow these project rules.

## Test before implementation

For new behavior or bug fixes, write a focused failing test first, run it to confirm the intended failure, then implement the smallest fix and refactor while green. Existing tests cover behavior-preserving cleanup; add a regression when changing a contract.

Use unit tests for isolated logic, PostgreSQL integration tests for transactions and migrations, and HTTP tests for auth and response contracts. Use real-network tests when peer addresses or server lifecycle matter. Do not mock away the behavior being tested. Documentation needs formatting/link checks, not artificial unit tests.

## Code conventions

- Keep Elysia 2 signatures: route options before handlers, chained return types for Eden, and `responseValue` in after-handle hooks. Check installed types when guidance disagrees; do not upgrade dependencies as a side effect.
- `app.ts` composes; `index.ts` listens. Features use `routes/<feature>/{index,model,service}.ts`. HTTP behavior belongs in `plugins/`; shared code belongs in `libs/`.
- Declare request and success-response schemas. Select public fields explicitly and serialize audit dates as ISO strings. Preserve `HTTPError.id` application errors and Better Auth's own response contract.
- Keep the tested OpenAPI RC compatibility fix until an upgrade proves it unnecessary. Keep docs policy exceptions scoped to `/openapi`.

## Safety rules

- Better Auth owns passwords/sessions. Use shared guards, and keep built-in admin mutations disabled unless equivalent authorization and auditing are implemented.
- Audited mutations and their audit records share a transaction. Preserve row locking for previous-role reads. Lists use capped integer pagination and unique ordering.
- Never trust client-supplied IP headers. Current limits use connection peers; proxy support must define and test trust for both application and Better Auth limits.
- Generate and review new migrations; never rewrite applied ones. Keep CLI `auth.config.ts` separate from Bun runtime imports and aligned on schema-affecting options.
- Preserve production-secret validation and `test/database-safety.ts`. Test resets require test mode and a separate local/Compose `_test` database without URL overrides. Never weaken the guard to make tests pass.
- Do not read or print secrets, cookies, or `.env` contents. Use `.env.example` and explicit test values. Verify the target before applying migrations; never test destructive actions against valuable data.

## Verify and report

```bash
bun run check
docker compose up --wait -d db-test
# Destructively resets only the disposable local test database:
NODE_ENV=test TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5433/app_test bun test
```

`check` runs Biome and TypeScript, not a security audit. TypeScript covers `src/`, `test/`, `scripts/`, and the auth and Drizzle configs. Run changed scripts against safe targets as well. Before completion, review affected callers, tests, migrations, API docs, and README. Report actual checks, unapplied migrations, and remaining limits. Do not publish, push, or install global tools merely because a skill suggests it.
