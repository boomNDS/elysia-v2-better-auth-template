# Deploy the API and email worker

Use one private PostgreSQL 18 database. Only the API needs a public HTTPS address. Choose one production mode before deployment.

- **Single service** - set `WORKER_MODE=embedded` and run `bun run start`. Each API replica also consumes jobs and runs the scheduler. Keep at least one replica running with continuous CPU.
- **Separate services (default)** - set `WORKER_MODE=separate` and run both the API and worker. Scale them independently. Email stays queued if no worker is running.

| Task                 | Command                         | When to run                                         |
| -------------------- | ------------------------------- | --------------------------------------------------- |
| Install dependencies | `bun install --frozen-lockfile` | Once per build                                      |
| Migrate the database | `bun run db:migrate`            | Once per release, before starting the new processes |
| Start the worker     | `bun run worker`                | Separate mode only, at least one instance           |
| Start the API        | `bun run start`                 | Continuously, behind HTTPS                          |

Scheduling runs inside the worker in either mode. The template defines no recurring jobs and needs no external cron service.

## First administrator

After migrations, register the intended administrator and verify their email. Confirm the account belongs to the intended operator and check the target database before running this one-off command with the API's production environment, including explicit `NODE_ENV=production` and `DATABASE_URL`.

```sh
bun run admin:promote --email owner@example.com
```

For the production image, use `scripts/admin-promote.ts --email owner@example.com` as the container arguments. The image already uses Bun as its entrypoint.

The command requires an existing verified, unbanned account and refuses to run if any admin exists. The promotion and a `user.bootstrap-admin` audit event commit together. The event has a null actor because the operator runs outside an HTTP session. Restrict access to one-off tasks and retain operator logs.

Use `PATCH /api/v1/users/:id/role` for later changes. Promote and verify a second administrator before demoting the first. The API returns `409 LAST_ADMIN` if no other verified, unbanned admin would remain.

## Choose a host

These examples use separate mode. In embedded mode, omit the standalone worker and allow the API outbound access to Resend.

- **VPS or VM** - Install Bun 1.5.0 and run both services from the same release directory as a non-root user. Give each its own process supervisor entry, working directory, environment and restart policy. Put the API behind an HTTPS reverse proxy.
- **Managed app platform** - Create a web service and a background worker from the same revision. Use the start commands above. Run migrations through one release task. Disable worker sleep and scale-to-zero.
- **Container platform** - Build one image and deploy it twice with different commands. Use a one-off task from the same image for migrations. Give only the API a public route. An example image definition appears below.
- **Request-only hosting** - If the host suspends CPU between requests or requires every process to listen on a port, run the worker on a separate always-on host with private access to the same database.

## Prepare the release

Use the Bun version in [`.tool-versions`](../.tool-versions) and [package.json](../package.json). Run all commands from the project root. Bun runs the TypeScript source directly.

```sh
bun --version
bun install --frozen-lockfile
bun run check
```

Run the [integration suite](../README.md#commands-and-tests) in CI against disposable PostgreSQL before promoting a release. **Never run tests, test migrations or development seeds against staging or production data.** Test setup drops the application, migration and queue schemas. The repository's Compose file is for local development.

### Container image

The [Dockerfile](../Dockerfile) installs production dependencies and includes the migration runner. The [build allowlist](../.dockerignore) excludes development files and root environment files. Run checks separately with development dependencies installed.

```sh
docker build -t my-api:release-1 .
```

This image sets `bun` as its entrypoint. Use `scripts/migrate.ts` as the migration argument, `src/worker.ts` as the worker argument and the default `src/index.ts` for the API. If the host replaces the entire entrypoint, use the full command, such as `bun src/worker.ts`. Inject configuration at runtime.

## Configure the environment

Provision separate databases and credentials for staging and production. Enable backups, verify a restore and use the database provider's TLS settings. Keep PostgreSQL off the public internet. Give Resend credentials and outbound HTTPS access to the worker process only. An API running an embedded worker needs both.

Set the [required production variables](CONFIGURATION.md#production-requirements) for each process. Review [runtime options](CONFIGURATION.md#runtime-options) before scaling. Drain pending mail before rotating the shared secret so workers can decrypt existing jobs.

### Capacity and limits

- `DB_POOL_MAX` defaults to 10 connections per API. `QUEUE_POOL_MAX` defaults to 3 per pg-boss client. Each accepts an integer from 1 to 100. Budget for one producer per API and one consumer per worker, including embedded workers. For example, one embedded replica defaults to 10 + 3 + 3 connections. Leave headroom for rolling deployments, migrations and operational tools.
- Each probe has its own limit of 100 requests per minute per resolved IP per API process. Include all probes sharing a proxy address when choosing check intervals. An exhausted probe limit returns 429.
- `MAX_REQUEST_BODY_BYTES` defaults to 1048576. Align the ingress request limit with the API. Direct S3 uploads need separate storage policies.

### Trusted proxies

By default, both rate limiters use the connection peer. To identify users behind a reverse proxy, set `TRUSTED_PROXY_IPS` to the exact addresses of the last hop, for example `10.0.0.4,10.0.0.5`. The proxy must **overwrite** `X-Real-IP` with one verified client address on every request. Restrict direct access to the API and make sure no untrusted workloads share the trusted addresses.

The API ignores `X-Forwarded-For` and falls back to the peer for unknown proxies or invalid and multi-value headers. If the host cannot guarantee stable peer addresses and header replacement, leave the list empty, enforce per-client limits upstream and account for shared peer buckets. Wildcards and CIDR ranges are unsupported.

## Roll out in order

1. **Confirm the target.** Check the environment, database host and database name in the host's settings without printing the connection string. Set `NODE_ENV=production` for the migration task to require an explicit PostgreSQL database URL. Review the release's SQL and confirm a backup is available.
2. **Run the migration once.** The [migration runner](../scripts/migrate.ts) applies Drizzle migrations, then installs or upgrades the `pgboss` schema and creates the `auth-email` queue. Use a migration role with the required schema permissions. If either step fails, stop the rollout and inspect both schemas before retrying.
3. **Start the worker in separate mode.** Look for `worker listening` in its logs. Give the process a restart policy. It has no HTTP health endpoint.
4. **Start the API.** For embedded mode, verify `worker listening` in the API logs too. Route the HTTPS origin to the API's listening port. Wait for `server listening` and a successful `/ready` response before shifting traffic.
5. **Verify rate limits.** Test with distinct clients through the actual ingress. Verify that supplying a fake forwarding header cannot change a client's bucket, and confirm both auth and application paths behave as expected.

Allow at least 30 seconds between SIGTERM and forced termination. The API drains requests and closes its database clients. The worker allows 12 seconds for active deliveries. Both processes have a 15-second shutdown deadline.

## Verify the release

Replace the example origin with your deployed API address. These checks make no writes.

```sh
API_URL=https://api.example.com
curl -fsS "$API_URL/health"
curl -fsS "$API_URL/ready"
curl -sS -o /dev/null -w '%{http_code}\n' "$API_URL/api/v1/me"
```

Expect `{"status":"ok"}`, then `{"status":"ready","checks":{"db":"ok"}}`, then HTTP `401` without a session. A `503` from `/ready` indicates a database connectivity problem. A `200` does not prove migrations or mail delivery succeeded.

In staging, sign up with a controlled inbox, verify the email, sign in and request a password reset. Confirm both links use the intended HTTPS origin. Check that the worker completes both jobs and that Resend reports delivery. Browser clients must include credentials when using session cookies.

## Email delivery

The API waits for PostgreSQL to accept the encrypted job. The [worker](../src/worker.ts) sends it through [Resend](https://resend.com/docs/api-reference/emails/send-email) with a five-second timeout. Failed attempts retry up to three times with exponential backoff. Identical requests reuse the same [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Tests intercept the external request locally.

## Monitor and recover

Use Pino request IDs to trace failures. Track p95 `durationMs` by route and alert on `email delivery failed` or `shutdown timed out`. Check Resend for bounces after acceptance.

- Alert on sustained readiness failures, elevated 5xx rates, rising latency, unavailable workers, growing queue age and failed deliveries. The queue's pending retention setting is 15 minutes. Investigate backlogs well before then.
- If mail stops, check the worker logs, database target, matching secrets and Resend configuration. Use the [read-only dashboard](DEVELOPMENT.md#local-queue-dashboard) over a private connection. Keep the dashboard and pgweb off public routes. Neither uses the API's session guards.
- If a release fails, pause traffic to unhealthy instances. Redeploy the last known-good API and worker together only if they support the current database schema and queued payloads. Otherwise, roll forward with a compatible fix. Application rollback does not undo database migrations. Never edit applied migrations or drop the queue to recover a deployment.
