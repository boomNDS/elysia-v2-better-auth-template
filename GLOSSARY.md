# Elysia 2 API Template

A base template for HTTP APIs: authentication, role-based access, request logging, and an audit trail. This glossary fixes the language used across code, docs, and conversations.

## Language

### Identity & access

**User**:
A registered identity that can authenticate to the API.
_Avoid_: account, member, customer

**Session**:
The authenticated period between a user's sign-in and sign-out or expiry.
_Avoid_: token, login

**Role**:
A named bundle of permissions, defined in code and assigned to users (e.g. admin, user).
_Avoid_: group, tier, level

**Permission**:
The right to perform one action on one kind of resource. Roles are made of permissions.
_Avoid_: scope, claim, entitlement

**Actor**:
The user on whose behalf an action is performed, as recorded in audit events.
_Avoid_: subject, principal, requester

### Observability

**Audit Event**:
An immutable record that an actor performed a specific action on a specific entity at a specific time.
_Avoid_: audit log, history entry, activity

**Request Log**:
A structured record of one HTTP request/response cycle: method, path, status, latency.
_Avoid_: access log
