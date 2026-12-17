# Adding Infrastructure Providers

This guide describes the extension mechanisms implemented. Stable
use-case IDs, repository IDs, payload shapes, permission strings, and HTTP
routes are application contracts and must not be renamed during a provider
swap.

## Supported swap scope

Repository variants can be swapped when they implement the same repository
interface and storage paradigm. A database, queue, or email provider is
replaceable only within the corresponding port or registry.

This template does **not** guarantee cross-store or cross-provider
transactions. Repository providers are selected per store, same-store
atomicity depends on the provider implementation, and Redis plus PostgreSQL
flows require provider-native operations or compensation. See
[`docs/transactions.md`](./transactions.md).

## Module manifest fields

When adding or changing a module manifest, declare all boundary fields:

- `kind`: `'domain'` for a business module or `'infrastructure'` for a
  repo-only or operational module.
- `audience`: `'tenant'` for organization-scoped users, `'platform'` for
  SYSTEM administrators, or `'internal'` for modules with no external
  audience. Startup validation enforces the permission boundary:
  `platform` modules may only declare `system.*` permissions, while
  `tenant`/`internal` modules may not declare `system.*` permissions.
- `consumes`: stable repository IDs owned by other modules that use cases in
  this module may access. Own-module repository IDs are derived from
  `repositories` bindings and must not be repeated in `consumes`.

Module boundaries are enforced by scoped repository managers during use-case
and job-script instantiation. Unknown, duplicate, or self-owned `consumes`
entries fail startup validation. Provider `select(config)` bindings are
orthogonal and must remain provider-specific, not module-boundary declarations.

## Add a repository provider variant

Use this when an existing repository key needs another implementation.

1. Define or reuse a domain repository interface under
   `src/modules/<domain>/entities/`.
2. Implement the variant under `src/modules/<domain>/repository/`.
3. Add a binding to the domain manifest:

```ts
defineRepositoryBinding({
	key: STABLE_REPOSITORY_IDS.session,
	provider: 'postgres',
	select: config => config.get('session.provider') === 'postgres',
	create: (client, container) =>
		new PostgresSessionRepository(client, container)
})
```

The `provider` must be a key in `DatabaseProviderName`. The `create` factory
receives the selected provider client and the dependency container.

Use `select` only with `Config`. There must be exactly one eligible binding:

- Zero eligible bindings throws a startup/application initialization error.
- Multiple eligible bindings throws an ambiguity error.
- Missing provider clients preserve lazy `get()` availability errors.

Never add a different repository interface or silently change use-case data
shapes to accommodate a provider.

## Add a database provider kind

Use this for a new database/runtime client such as MySQL or DynamoDB.

1. Add the canonical name to `src/infrastructure/providers/providerNames.ts`.
2. Add an entry to `src/infrastructure/providers/registry.ts`.
3. Extend `DatabaseClientsMap` and `ProviderClassesMap` in
   `src/infrastructure/databaseManager.ts`.
4. Implement provider lifecycle methods:
   `connect()`, `disconnect()`, and the client return type.
5. Add the provider to `DATABASE_PROVIDERS` configuration if it must be
   selectable at startup.
6. Add registry, initialization, shutdown, and unknown-provider tests.

The registry entry must satisfy `Record<DatabaseProviderName, ...>`. Keep
the leaf provider-name list, Convict validation, registry keys, and explicit
client maps in sync. The database manager constructs providers eagerly and
initializes only configured providers.

## Add an email provider

1. Add the provider name to
   `src/services/email/providers/providerNames.ts`.
2. Add a factory to
   `src/services/email/providers/registry.ts`.
3. Add provider-specific Convict configuration in `src/services/config.ts`.
4. Implement the `EmailProvider` interface returned by the registry.
5. Set `EMAIL_PROVIDER` to the canonical name.

The provider-name list and registry keys must be complete. Runtime resolution
is centralized in `resolveEmailProvider()` and unknown names throw an
application error.

The current providers are `log` and `nodemailer`.

## Add a queue name

1. Add the canonical name to `src/infrastructure/queues.ts`.
2. Add a worker argument such as `npm run worker <queue-name>`.
3. Dispatch only through `JobService` and `QueueManager`; domain code must use
   `QueuePort` rather than BullMQ types.
4. Route the payload through `jobType` as `useCase` or `jobScript`.

The current queue names are `emails` and `maintenance`. `maintenance` is
reserved for worker-only operational reconciliation, including
`SagaReconcileJob`; it is not a business-domain queue.

The saga domain repository is intentionally PostgreSQL-only. Provider swaps
must preserve the transaction context and durable process-state semantics;
replacing PostgreSQL or adding another provider variant requires a new explicit
binding and the same cross-store transaction limitations described in
[`docs/transactions.md`](./transactions.md).

## Add a queue provider

Use this to replace BullMQ with another queue system.

1. Add the canonical name to
   `src/infrastructure/queueProviders/providerNames.ts`.
2. Add `createProvider` and `createWorker` factories to
   `src/infrastructure/queueProviders/registry.ts`.
3. Implement `JobQueueProvider`, `QueuePort`, and `WorkerPort` in neutral types
   under `src/types/queue/QueuePort.ts`.
4. Add the Convict format in `src/services/config.ts`.
5. Set `QUEUE_PROVIDER` to the canonical name.
6. Add provider and registry tests.

Do not move these contracts into the provider implementation:

- `payloadVersion`
- `jobType` discrimination: `useCase` or `jobScript`
- stable queue names
- `JobService` and `worker.ts` routing behavior

Dispatch options are intentionally limited to `delayMs`, `priority`,
`attempts`, and fixed/exponential `backoff`.

## Validation checklist

For every provider extension, verify:

- Name lists and runtime registries agree.
- Convict configuration accepts only registered names.
- Missing and ambiguous repository bindings fail explicitly.
- Provider lifecycle and worker tests cover success and failure paths.
- Use cases remain vendor-neutral.
- Documentation and `.env.example` show the new environment setting.
- Cross-store transactions are not implied by the new provider.

Run the smallest relevant test first, then:

```sh
npx vitest run <focused-test>
npm run typecheck
npm run build
npm test
npm run lint
```
