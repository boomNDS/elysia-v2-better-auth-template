# Elysia v2 + Better Auth

[![CI](https://github.com/boomNDS/elysia-v2-better-auth-template/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/boomNDS/elysia-v2-better-auth-template/actions/workflows/ci.yml) ![Bun](https://img.shields.io/badge/Bun-black?logo=bun&logoColor=white) ![Elysia](https://img.shields.io/badge/Elysia-2.0.0--rc.14-blue) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white) ![License](https://img.shields.io/badge/license-MIT-green)

A Bun API template with Elysia 2 RC, Better Auth, PostgreSQL and Drizzle ORM.

## Setup

<!-- template:start -->

Choose **Use this template** on GitHub, clone the new repository and open its directory. With Bun 1.5.0 installed, run `bun run init` once to use the lowercase directory name and version `0.1.0`, or customize them before setup.

```sh
bun run init inventory-api --repo team/inventory-api --version 0.1.0 --description "Inventory service"
```

The command updates `package.json`, the root workspace in `bun.lock` and this README. It removes these instructions and drops the CI badge unless you provide `--repo owner/repo`. It leaves Git remotes, dependencies, environment files and databases alone.

<!-- template:end -->

Install Bun 1.5.0 and Docker with Compose. If ports 5432, 5433 or 8081 are busy, [configure local ports](docs/CONFIGURATION.md#local-compose-ports) before setup.

```sh
bun run setup
bun run dev
```

Open [API docs](http://localhost:3000/docs) or check [database readiness](http://localhost:3000/ready).

Setup installs dependencies, starts PostgreSQL on `127.0.0.1:5432` by default and applies migrations. It creates a local auth secret only when `.env` is absent. For another database, follow [custom setup](docs/DEVELOPMENT.md#databases).

## What ships with the API

| Capability     | Default behavior                                                    | Where to start                                               |
| -------------- | ------------------------------------------------------------------- | ------------------------------------------------------------ |
| HTTP and types | Elysia 2 RC, request validation and OpenAPI                         | [Follow a request](DESIGN.md#follow-a-request)               |
| Authentication | Better Auth, email verification and cookie sessions                 | [Sign in locally](#authentication)                           |
| Access control | User and admin roles, permission checks and audited role changes    | [Add a role](docs/DEVELOPMENT.md#add-a-role-and-permissions) |
| Data           | PostgreSQL 18, Drizzle migrations and paginated lists               | [Configure databases](docs/DEVELOPMENT.md#databases)         |
| Email          | Local logging and encrypted production jobs with pg-boss and Resend | [Choose a worker mode](docs/DEPLOYMENT.md)                   |
| Operations     | Request IDs, Pino logs, rate limits and readiness checks            | [Deploy the API](docs/DEPLOYMENT.md#roll-out-in-order)       |

Start with the [customization checklist](docs/CUSTOMIZATION.md). The [optional examples](examples/README.md) cover owner-only CRUD, a typed Eden client, background jobs, S3 uploads and webhook verification. They add no routes or tables to the default API.

## Authentication

For a quick local test, leave the server running and open a second terminal. Seed the verified development accounts, sign in and pass the session cookie directly to the next request.

```sh
bun run db:seed
curl -fsS -c - -o /dev/null http://localhost:3000/api/auth/sign-in/email \
  -H 'Content-Type: application/json' \
  -d '{"email":"user@example.com","password":"user-password-change-me"}' |
  curl -fsS -b - http://localhost:3000/api/v1/me
```

Expect a user object with the role `user`. For admin routes, use `admin@example.com` and `admin-password-change-me`. These defaults are for local development only. Seeding skips existing emails.

To test signup instead, register with a new email and follow the verification link in the development server logs. Browser clients must send `credentials: 'include'` and use an origin listed in `ALLOWED_ORIGINS`.

For the first production administrator, follow [First administrator](docs/DEPLOYMENT.md#first-administrator). Further role changes use the audited API. Demoting the last active admin returns HTTP 409 with code `LAST_ADMIN`.

For password reset emails, supply `redirectTo` with the URL of your frontend reset form. See the [browser reset flow](docs/DEVELOPMENT.md#password-reset).

## API endpoints

| Method | Path                               | Access / purpose                                         |
| ------ | ---------------------------------- | -------------------------------------------------------- |
| POST   | `/api/auth/sign-up/email`          | Register with `name`, `email`, and `password`            |
| POST   | `/api/auth/sign-in/email`          | Sign in with `email` and `password`                      |
| POST   | `/api/auth/request-password-reset` | Request a reset email with `email` and `redirectTo`      |
| POST   | `/api/auth/reset-password`         | Set a password with a single-use token                   |
| POST   | `/api/auth/sign-out`               | End a session                                            |
| GET    | `/api/auth/get-session`            | Read the current session                                 |
| GET    | `/api/v1/me`                       | Signed-in user                                           |
| GET    | `/api/v1/users`                    | Admin only, list users                                   |
| PATCH  | `/api/v1/users/:id/role`           | Admin only, send `{"role":"admin"}` or `{"role":"user"}` |
| GET    | `/api/v1/audit-events`             | Requires `audit:read` (admin by default)                 |
| GET    | `/health`                          | Public process liveness                                  |
| GET    | `/ready`                           | Database readiness (503 when unavailable)                |
| GET    | `/docs`                            | Scalar documentation UI                                  |
| GET    | `/openapi.json`                    | Application OpenAPI specification                        |

Both lists return `{ data, pagination }`. Read [the response conventions](docs/DEVELOPMENT.md#response-conventions) before migrating an existing client. List endpoints accept `page` and `pageSize` (defaults 1 and 20, maximum page size 100). Use an [idempotency key](docs/DEVELOPMENT.md#retrying-a-role-change) when retrying a role change.

## Configuration

Local setup works with the defaults. Override them in `.env` as needed and keep it out of Git.

| Variable             | Local default                                     |
| -------------------- | ------------------------------------------------- |
| `PORT`               | `3000`                                            |
| `POSTGRES_PORT`      | `5432` (development)                              |
| `POSTGRES_TEST_PORT` | `5433` (disposable tests)                         |
| `DASHBOARD_PORT`     | `8082` (local pg-boss dashboard)                  |
| `PGWEB_PORT`         | `8081` (optional database UI)                     |
| `DATABASE_URL`       | `postgres://postgres:postgres@localhost:5432/app` |
| `BETTER_AUTH_SECRET` | Generated on first setup if `.env` is absent      |
| `BETTER_AUTH_URL`    | `http://localhost:<PORT>`                         |
| `ALLOWED_ORIGINS`    | `http://localhost:3000` regardless of port        |

## Project structure

Use a separate database and secret for each project. See [adding roles and permissions](docs/DEVELOPMENT.md#add-a-role-and-permissions) to customize access.

```text
src/
  app.ts       Registers plugins and routes
  index.ts     Starts the HTTP server and handles shutdown
  worker.ts    Runs the standalone email worker
  routes/      Feature modules for users, audit events and health checks
  plugins/     Auth guards, logging, rate limits and OpenAPI
  libs/        Shared auth, database, mail and queue code
drizzle/       SQL migrations and snapshots
examples/      Optional features and client examples
scripts/       Setup, migrations, seeding and OpenAPI export
test/          Unit and integration suites
```

[Remove unused examples and tools](docs/DEVELOPMENT.md#removing-optional-features) to keep the project small.

For your first endpoint, copy the [health route](src/routes/meta/index.ts) pattern into `src/routes/<feature>/index.ts`. Define request and response schemas in `model.ts`, put business logic in `service.ts` as needed and register the route with `.use()` in [src/app.ts](src/app.ts). See [users](src/routes/users/index.ts) for session and admin guards.

## Commands and tests

| Command                  | Purpose                                                      |
| ------------------------ | ------------------------------------------------------------ |
| `bun run dev`            | Start the API with hot reload                                |
| `bun run openapi:export` | Write the application contract to `openapi.json`             |
| `bun run db:generate`    | Generate migrations after a schema change                    |
| `bun run db:migrate`     | Apply reviewed migrations to the configured database         |
| `bun run dashboard`      | Inspect local queues on `DASHBOARD_PORT` with Node.js 22.12+ |
| `bun run start`          | Start the API without hot reload                             |
| `bun run worker`         | Run the production email worker separately                   |
| `bun run check`          | Check formatting, lint and TypeScript                        |
| `bun run test:unit`      | Run tests without Docker                                     |
| `bun run test:docker`    | Smoke test the production image with isolated PostgreSQL     |
| `bun run security:check` | Check for high or critical dependency advisories             |

**Use only a disposable test database.** Integration tests and plain `bun test` drop the `public`, `drizzle` and `pgboss` schemas, even for filtered runs. Check [the test database settings](docs/CONFIGURATION.md#local-tools) first.

```sh
docker compose up --wait -d db-test
bun run test:integration
```

## Docker deployment

Build the production image and run migrations once per release. This example runs the worker inside the API. Supply a private runtime file outside the repository with the [required production settings](docs/CONFIGURATION.md#production-requirements), including a PostgreSQL URL reachable from the container, HTTPS origins and Resend credentials.

```sh
docker build -t my-api .
docker run --rm --env-file /path/to/production.env my-api scripts/migrate.ts
docker run --rm --env-file /path/to/production.env -e WORKER_MODE=embedded -e PORT=3000 -p 127.0.0.1:3000:3000 my-api
```

Put the API behind an HTTPS reverse proxy. Check `/ready` before routing traffic and monitor mail delivery separately.

[Development](docs/DEVELOPMENT.md) · [Configuration](docs/CONFIGURATION.md) · [Deployment](docs/DEPLOYMENT.md) · [Architecture](DESIGN.md) · [Release notes](CHANGELOG.md) · [MIT license](LICENSE)
