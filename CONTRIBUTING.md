# Contributing

## Local setup

Requirements: Node.js 22+, npm, PostgreSQL, Redis, and MongoDB.

MongoDB is required by default because `.env.example` lists it in
`DATABASE_PROVIDERS` and sets `AUDIT_PROVIDER=mongo`. To run without MongoDB,
set `DATABASE_PROVIDERS=postgres,redis` and `AUDIT_PROVIDER=postgres` in `.env`
before running setup.

```sh
npm install
npm run setup
npm test
npm run typecheck
npm run build
```

`npm run setup` creates `.env` from `.env.example`, generates the Prisma client,
deploys migrations, seeds the database, and briefly starts the API to confirm
that `/docs` is reachable.

Configure PostgreSQL, Redis, MongoDB, JWT, email, and Stripe values in `.env`
before running setup. For MongoDB audit storage, set `AUDIT_PROVIDER=mongo`;
for PostgreSQL audit storage, set `AUDIT_PROVIDER=postgres`.

For provider variants and new database, queue, or email provider kinds, follow
[`docs/adding-infrastructure.md`](docs/adding-infrastructure.md). Provider
swaps remain per-store; cross-store atomicity is not guaranteed.

## Adding a new module

1. Add the Prisma models and enums in `prisma/schema.prisma`.
2. Run `npx prisma migrate dev --name <change-name>` and
   `npx prisma generate`.
3. Define domain entities and DTOs in
   `src/modules/<domain>/entities/`.
4. Implement the repository interface and provider implementation under
   `src/modules/<domain>/repository/`.
5. Register the repository binding and stable use-case IDs in
   `src/modules/<domain>/<domain>.manifest.ts`.
6. Add use cases under `src/modules/<domain>/useCases/<action>/`:
   - `<Domain><Action>UseCase.ts`
   - `<Domain><Action>JobInterface.ts`
   - `<domain><action>UseCaseRules.ts`
   - `index.ts`
7. For private use cases, declare `static permission` and
   `static getPermissionValidationData()`. Apply `permissionMiddleware` only to
   private use cases.
8. For tenant-owned resources, derive `organizationId` from the active
   membership and call `assertTenantScope(job, organizationId)` as the first
   statement in `run()`.
9. Add Express routes with the standard middleware chain. Compose
   `moduleGuard('<module>')` with `permissionMiddleware` for private module
   routes.
10. Add the use case and repository bindings to
    `src/modules/applicationManifest.ts`.
11. Add the route to `OPERATIONS` in
    `src/http/openapi/openApiSpec.ts` with the stable use-case ID.
12. Update `prisma/seed.ts` with modules, permissions, roles, and membership
    module data when needed.
13. Add focused Vitest unit tests. Reset repository/container singletons with
    `resetContainer()` or `resetRepositoryManager()` when tests use them.
14. Update `docs/domain-map.md`, the Bruno collection, and this guide if the
    public developer workflow changes.

## Validation

Run the smallest relevant test first:

```sh
npx vitest run src/modules/<domain>/<domain>.test.ts
npm run typecheck
npm run build
npm test
npm run lint
```

Tests must be under `src/**/*.test.ts`. Do not enable
`RUN_EMAIL_INTEGRATION_TESTS=true` in automated runs.
