# Project structure follows Elysia's official feature-based guide

The template's layout follows the Elysia 2 best-practice page (next.elysiajs.com/essential/best-practice): `routes/<feature>/{index,service,model}.ts` for features, `plugins/` for reusable HTTP/lifecycle behavior, `libs/` for shared code with no Elysia coupling, `index.ts` listen-only, `app.ts` for composition. Services are plain functions receiving values, never the request context.

## Considered options

- **The team spec's layered split** (`http/` + `modules/` + `infra/` + `config/`, with framework-free business modules) — rejected for this template: the template is committed to Elysia, and the official layout keeps a feature's routes, logic, and schemas in one folder so a change doesn't fan out across type-based directories. The spec's split remains the right call for a project that must share business logic with non-Elysia entry points such as Next.js Route Handlers; this template is not that project.
