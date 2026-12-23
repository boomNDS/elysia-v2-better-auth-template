#!/usr/bin/env bash
set -euo pipefail

image=$(docker build -q .)
api=""
cleanup() {
  if [[ -n ${api:-} ]]; then docker stop -t 20 "$api" >/dev/null || true; fi
  docker stop "$db" >/dev/null || true
}

# Share only the disposable database's loopback interface. No host ports or outbound mail.
db=$(docker run --rm -d --network none --tmpfs /var/lib/postgresql \
  -e POSTGRES_DB=smoke_test -e POSTGRES_PASSWORD=smoke postgres:18)
trap cleanup EXIT
for i in {1..30}; do
  if docker exec "$db" pg_isready -q -h 127.0.0.1 -U postgres -d smoke_test; then break; fi
  sleep 1
done
docker exec "$db" pg_isready -h 127.0.0.1 -U postgres -d smoke_test

args=(--rm --network "container:$db" -e DATABASE_URL=postgres://postgres:smoke@127.0.0.1:5432/smoke_test)
docker run "${args[@]}" "$image" scripts/migrate.ts
api=$(docker run -d "${args[@]}" -e WORKER_MODE=embedded \
  -e BETTER_AUTH_SECRET=smoke-test-only-0123456789abcdef0123456789abcdef \
  -e BETTER_AUTH_URL=https://api.example.com -e ALLOWED_ORIGINS=https://app.example.com \
  -e RESEND_API_KEY=test-only -e RESEND_FROM=auth@example.com "$image")

docker exec "$api" bun -e '
  const base = "http://127.0.0.1:3000"
  for (let i = 0; i < 60; i++) {
    const ready = await fetch(base + "/ready", {signal: AbortSignal.timeout(1000)}).catch(() => null)
    if (ready?.ok) break
    await Bun.sleep(250)
  }
  for (const [path, expected] of [["/health", 200], ["/ready", 200], ["/api/v1/me", 401]]) {
    const {status} = await fetch(base + path, {signal: AbortSignal.timeout(3000)})
    console.log(path, status)
    if (status !== expected) process.exit(1)
  }
'
docker logs "$api" | grep -F 'worker listening'
