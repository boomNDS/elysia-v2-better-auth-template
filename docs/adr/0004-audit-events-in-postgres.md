# Audit events are persisted in PostgreSQL, separate from request logs

Two distinct records are kept. Request logs (pino to stdout) cover every HTTP request and are ephemeral operational data. Audit events cover only mutating domain actions and answer "who changed what": they must survive log rotation and be queryable, so they live in an append-only `audit_events` table, written by an audit service called from the same mutation path.

## Consequences

- Every mutating module must call the audit service; a mutation without an audit event is a bug.
- The table receives INSERTs only — no updates, no deletes — enforced by convention and, where possible, database permissions.
- Querying audit events is an admin-only API concern, not a log-grep exercise.
