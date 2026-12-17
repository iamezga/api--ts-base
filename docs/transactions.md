# Transaction Strategy

Repository providers are selected per store. This means repository implementations
are interchangeable only within compatible storage paradigms, and a repository
swap does not create a distributed transaction.

## Scope of atomicity

- Cross-store operations do **not** guarantee atomicity.
- Same-store multi-entity operations are atomic only when the selected provider
  implements and opts into a transaction mechanism.
- The current PostgreSQL implementation exposes `TransactionRunner` through the
  dependency container for opt-in use by PostgreSQL repositories.
- Redis and other providers are outside `TransactionRunner`; they must use
  provider-native atomic operations or compensating actions.

## Current flows

- **Password reset:** password update and an `auth.passwordReset.v1` saga
  instance are committed together in PostgreSQL. Recovery-token consumption,
  session revocation, and confirmation-email dispatch are post-commit Redis/
  queue steps resumed by the reconciler. These steps are forward-recovery only:
  there is no compensation that restores the previous password or compensates
  password reset. Post-commit cleanup failures are recorded durably and never
  fail the successful HTTP reset response.
- **Organization creation:** `OrganizationRepository.createWithOwnerBootstrap`
  creates the organization, tenant roles, role permissions and the owner
  membership in a single PostgreSQL transaction.
- **Role repository:** some role and role-permission operations use the same
  Prisma client and already implement provider-local atomicity internally.

## How sagas work

A saga instance is a PostgreSQL process record with a versioned `type`, a
`status`, flow-specific JSON context, and ordered `SagaStep` rows. The only
saga type in this template is `auth.passwordReset.v1`; adding a new flow means
adding a type in `src/modules/saga/sagaTypes.ts` and a reconciler branch in
`SagaReconcileJob`.

The reconciler is `SagaReconcileJob`, scheduled on the `maintenance` queue.
It scans stale instances after a grace period and dispatches by saga type:

- `pending` and `in-progress` instances resume unfinished forward steps.
- `compensating` instances are unexpected for the password-reset flow and
  dead-letter.
- `compensated` and `completed` instances are terminal success states.
- `dead` instances have exhausted recovery attempts.
- Unknown saga types dead-letter immediately.

Every step stores status, attempts, last error, payload, and optional
compensation data. It must be safe to re-execute. Password-reset cleanup uses
idempotent Redis delete-all operations.

When the reconciler reaches the configured attempt limit, it marks the saga
`dead`, emits a high-severity log, and records `saga.dead_letter` for manual
review. Reconciliation is not alerting: applications must provide their own
monitoring channel for stale or dead sagas.

The reconciler has no guarantee of exactly-once execution. Queue dispatch
and external-store operations may repeat, so every step and compensation must
remain deterministic and idempotent.

## Adding same-store transactions

Repositories that support transactional operations may accept an optional
`TransactionContext` (an opaque handle from `src/types/services/TransactionRunner.ts`)
and unwrap it to their vendor-specific client internally. Use cases may access
`container.services.transactionRunner.withTransaction(...)` only for PostgreSQL
operations. Do not add a `TransactionRunner` call where it would imply
cross-store atomicity.

Implementing a full Unit of Work is rejected for this project. It would spread
provider-neutral orchestration across repositories without providing
cross-provider ACID guarantees and would not solve Redis/Postgres flows.
