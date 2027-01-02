# Elysia examples

These examples run in tests. The default API and Docker image exclude this directory.

## Try the examples

Run `bun run test:unit` to exercise S3 signing and webhook verification locally. The remaining examples use real sessions, PostgreSQL and pg-boss.

**Use a disposable test database.** The [test preload](../test/setup.ts) resets the public, migration and queue schemas even when you select one test. Verify the [database settings](../docs/CONFIGURATION.md#local-tools) first.

```sh
docker compose up --wait -d db-test
NODE_ENV=test bun test test/integration/projects.test.ts test/integration/examples.test.ts
```

## Projects

Follow a project rename through the [routes](projects/index.ts), [schemas](projects/model.ts) and [service](projects/service.ts). The session supplies the owner ID. Each read, update and delete filters by owner in SQL, including requests from admins. A missing project and another user's project both return 404. Each successful write records an audit event in the same transaction.

| Method | Path                   | Body or query            | Success                      |
| ------ | ---------------------- | ------------------------ | ---------------------------- |
| POST   | `/api/v1/projects`     | `{"name":"Launch"}`      | 201 with ID and name         |
| GET    | `/api/v1/projects`     | `?page=1&pageSize=20`    | 200 with data and pagination |
| GET    | `/api/v1/projects/:id` | —                        | 200 with ID and name         |
| PATCH  | `/api/v1/projects/:id` | `{"name":"Launch plan"}` | 200 with ID and new name     |
| DELETE | `/api/v1/projects/:id` | —                        | 200 with ID                  |

### Adopt the feature

1. Copy the four TypeScript files in [projects](projects/) to `src/routes/projects/`. Change their import prefix from `../../src/` to `../../`. Review the [table](projects/table.ts), including its policy of deleting projects when the owner is deleted.
2. Export the table from [the Drizzle schema](../src/libs/db/table.ts) with `export { projects } from '../../routes/projects/table'`. Run `bun run db:generate` and review the generated SQL. Format the new snapshot and updated journal with `bunx biome format --write drizzle/meta/0004_snapshot.json drizzle/meta/_journal.json`, substituting your snapshot number. Confirm the database target before running `bun run db:migrate`. The [example SQL](projects/projects.sql) is a test fixture. Leave it out of the migration history.
3. In [app.ts](../src/app.ts), import `projectRoutes` from `./routes/projects` and append `.use(projectRoutes)` to the chain before the `App` type. Keep the existing auth and OpenAPI plugins.
4. Point the [project test](../test/integration/projects.test.ts) at the new routes. Remove the fixture load and unused `sql` import because the test preload now runs your migration. Update the [default API assertion](../test/integration/examples.test.ts) to expect the new paths. Remove the redundant example directory.
5. Run `bun run check`, `bun run test:integration` and `bun run openapi:export`. Check the five operations in `/docs` and try them with a signed-in account.

## Eden client

[eden-client.ts](eden-client.ts) imports the server's `App` type and sends requests to an API origin. The browser includes session credentials. Call this from a frontend on an allowed origin.

```ts
import { createClient } from './eden-client'

const client = createClient('http://localhost:3000')
const user = await client.currentUser()
console.log(user ? 'Signed in' : 'Sign in required')
```

A 401 becomes `null`. Other errors propagate to the caller. In a separate frontend, install the matching `@elysia/eden` version and point the type-only import at the shared API type. Never bundle server configuration or database clients into a browser build.

## Background job

[background-job.ts](background-job.ts) counts events for a given audit action. The job payload contains the action name. Its result is a count at execution time. Retries repeat a read without changing application data.

The [integration test](../test/integration/examples.test.ts) shows the full lifecycle with separate clients. To adopt it, move the module into `src/libs/`, adjust its database imports and connect the following calls.

| Process   | Call                                                 | When                                                              |
| --------- | ---------------------------------------------------- | ----------------------------------------------------------------- |
| Migration | `await installAuditCount(boss)`                      | After starting the migration client in `migrateQueue`             |
| Worker    | `await workAuditCount(worker, db)`                   | Once after the worker starts, using a Drizzle database connection |
| Producer  | `await enqueueAuditCount(producer, 'user.set-role')` | From a trusted task after the producer starts                     |

Keep queue installation in migrations. Close the database connection on standalone worker shutdown if you add one. Keep job outputs private and check permissions before exposing audit counts through an API. Do not use the authentication mail queue for this work.

## Uploads and webhooks

See [optional integrations](../docs/DEVELOPMENT.md#optional-integrations) for the [S3 signing helper](storage.ts), [webhook verification](webhook.ts) and their deployment requirements.
