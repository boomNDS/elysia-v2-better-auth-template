# Customize your API

## First local run

- [ ] Run `bun run init` once in your new clone. Check the project name, package version, README and CI badge. See [setup](../README.md#setup).
- [ ] Run `bun run setup`, then `bun run dev`. Check that [readiness](http://localhost:3000/ready) returns 200 and open [the API reference](http://localhost:3000/docs).
- [ ] Follow the [local sign-in walkthrough](../README.md#authentication) to verify a session and read your profile.

## First feature

- [ ] Follow [one authenticated request](../DESIGN.md#follow-a-request) from routing through the database.
- [ ] Decide who can read and change each resource. Review the [permission guide](DEVELOPMENT.md#add-a-role-and-permissions) and [owner-only Projects example](../examples/README.md#projects).
- [ ] Keep the [examples](../examples/README.md) you need and [remove unused features](DEVELOPMENT.md#removing-optional-features).
- [ ] Add [a route](DEVELOPMENT.md#add-a-route), request and response schemas, and tests for success, invalid input and denied access. Generate and review a migration if the schema changes.
- [ ] Run `bun run openapi:export` to inspect the client contract. Try the [typed client](../examples/README.md#eden-client).

## Before deployment

- [ ] Configure [production settings](CONFIGURATION.md#production-requirements), including HTTPS origins and fresh credentials. Set trusted proxy addresses only when the proxy overwrites the client address.
- [ ] Choose [separate or embedded delivery](DEPLOYMENT.md), verify the sender and test the [password reset redirect](DEVELOPMENT.md#password-reset) against your frontend.
- [ ] Run `bun run check`, `bun run test:unit`, and `bun run test:docker`. Run [integration tests](../README.md#commands-and-tests) only against a verified disposable database.
- [ ] Follow the [rollout guide](DEPLOYMENT.md#roll-out-in-order), create the [first administrator](DEPLOYMENT.md#first-administrator) and confirm a non-admin still receives 403 on user management routes.
