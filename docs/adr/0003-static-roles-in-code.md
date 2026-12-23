# Roles are static and defined in code

Roles and their permission statements live in versioned code (a single `permissions.ts` using Better Auth's `createAccessControl`), not in the database. Runtime-editable roles — Better Auth's organization plugin with dynamic access control — exist to serve multi-tenant products; this template is a single-tenant API, so a roles UI, permission cache invalidation, and role-data migrations would buy nothing.

## Consequences

- Adding or changing a role is a code change and a deploy, not an admin action.
- Permission checks are synchronous and testable without a database.
- If multi-tenancy ever arrives, this decision is revisited — the access-control statements carry over to the organization plugin.
