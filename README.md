# Elysia v2 + Better Auth

[![CI](https://github.com/boomNDS/elysia-v2-better-auth-template/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/boomNDS/elysia-v2-better-auth-template/actions/workflows/ci.yml) ![Bun](https://img.shields.io/badge/Bun-black?logo=bun&logoColor=white) ![Elysia](https://img.shields.io/badge/Elysia-2.0.0--rc.4-blue) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white) ![License](https://img.shields.io/badge/license-MIT-green)

A Bun API template with Elysia 2 RC, Better Auth, PostgreSQL and Drizzle ORM.

## Setup

Choose **Use this template** on GitHub, clone your new repository and open its directory. Install Bun 1.5.0 and Docker with Compose.

```sh
bun run setup
bun run dev
```

Open [API docs](http://localhost:3000/openapi) or check [database readiness](http://localhost:3000/ready).

Setup installs dependencies, starts PostgreSQL on `127.0.0.1:5432` and applies migrations. It creates a local auth secret only when `.env` is absent. For another database, follow [custom setup](docs/DEVELOPMENT.md#databases).

## Start a new project

- Point the CI badge and its link at your repository.
- Update `name` and `version` in `package.json` and match the root workspace name in `bun.lock`. Use a separate database and secret for each project.
- Run `bun run db:seed` for [verified local accounts](docs/CONFIGURATION.md#local-tools), or sign up and follow the verification link in the development logs.
- Use the [route examples](docs/DEVELOPMENT.md#add-a-route) to add your first endpoint.

## Features

- Email verification, password resets, cookie sessions and admin roles
- Paginated user lists and audited role changes with optional idempotency keys
- CORS, security headers, per-IP rate limits and structured request logs
- Production email through pg-boss and Resend, with separate or embedded workers
- Docker deployment, health checks and graceful shutdown

## Commands and tests

| Command                  | Purpose                                                  |
| ------------------------ | -------------------------------------------------------- |
| `bun run check`          | Check formatting, lint and TypeScript                    |
| `bun run test:unit`      | Run tests without Docker                                 |
| `bun run test:docker`    | Smoke test the production image with isolated PostgreSQL |
| `bun run security:check` | Check for high or critical dependency advisories         |

**Use only a disposable test database.** Integration tests and plain `bun test` drop the `public`, `drizzle` and `pgboss` schemas, even for filtered runs. Check [the test database settings](docs/CONFIGURATION.md#local-tools) first.

```sh
docker compose up --wait -d db-test
bun run test:integration
```

## Documentation

- [Development](docs/DEVELOPMENT.md) · Routes, endpoints, migrations and queue dashboard
- [Configuration](docs/CONFIGURATION.md) · Environment variables and defaults
- [Deployment](docs/DEPLOYMENT.md) · Production setup, workers and monitoring
- [Architecture](DESIGN.md) · Project structure and design choices

[Release notes](CHANGELOG.md) · [MIT license](LICENSE)
