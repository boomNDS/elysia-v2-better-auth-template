# Glossary

- **User** - A registered identity. A Better Auth account links a user to a sign-in method.
- **Session** - A signed-in user's access until expiry, sign-out or revocation.
- **Role** - A named set of permissions defined in code, such as `admin` or `user`.
- **Permission** - Authorization to perform a specific action on a resource.
- **Actor** - The user performing an action. For a role change, the actor is the admin and the target is the user whose role changes.
- **Audit event** - A record of an action, actor, target and time. The application treats these records as append-only.
- **Request log** - A structured record of an HTTP request, including method, path, status and duration.
