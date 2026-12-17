# Project Instructions

TypeScript/Express API template using Clean Architecture for multi-tenant applications. Node 22+, npm.

## Commands

```bash
cp .env.example .env           # Required first step — dev/worker scripts wrap with dotenv -e .env --
npx prisma generate            # Required after cloning or changing prisma/schema.prisma
npx prisma migrate dev --name init   # First run only: creates prisma/migrations (needs Postgres)
npm run dev                    # Start API server (hot-reload via tsx watch)
npm run worker emails          # Start the email worker
npm run worker maintenance     # Start the saga-reconciliation worker
npm test                       # Run all tests (~7s, no external services needed)
npx vitest run src/path/Foo.test.ts  # Run a single test file
npm run test:coverage          # Run tests with coverage report
npm run typecheck              # Run type checking for both source and test files (tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.vitest.json)
npm run build                  # Type-check src/ and compile to dist/
npm run lint                   # ESLint (pre-push hook only runs lint, not tests or build)
npm run format                 # Prettier (tabs, no semicolons, single quotes, no trailing commas)
npx tsx prisma/seed.ts          # Seed database (loads .env itself; no npm script)

# Docker (dev backing services: postgres, mongo, redis)
docker compose up -d postgres mongo redis   # Start backing services
npm run setup -- --docker                   # .env with compose URLs + JWT_SECRET + migrate/seed
npm run dev                                 # API against dockerized DBs (hot reload)
docker compose --profile api --profile worker up -d   # Fully containerized api+worker
```

**Important quirks:**

- Tests are discovered only under `src/**/*.test.ts`. A `test/` directory is not watched.
- `resetContainer()` / `resetRepositoryManager()` must be called in tests that touch those singletons.
- `EmailService.integration.test.ts` is skipped by default; never set `RUN_EMAIL_INTEGRATION_TESTS=true` during automated runs as it sends real emails.

## Architecture

### Request Lifecycle

Every HTTP request flows through a fixed middleware chain:

```
requestDataMiddleware → jobMiddleware → [authMiddleware] → [rateLimiterMiddleware]
  → requestPayloadMiddleware → [permissionMiddleware] → validationMiddleware
  → useCaseMiddleware → sendJsonMiddleware
                      ↓ (on error)
               errorMiddleware
```

The [**`Job`**](src/lib/Job.ts) object is the central per-request context. Created by `jobMiddleware`, it carries:

- `data` — sanitized payload (body, query, params merged by `requestPayloadMiddleware`)
- `meta` — IP, URL, method, request ID, rate-limit info
- `user` — `AuthenticatedUser`, set by `authMiddleware` (private routes only)
- `logger` — Pino child logger tagged with request ID for full traceability

Use cases receive a `Job`, never Express `req`/`res`. All `get*()` methods return deep clones.

### Module Structure

Each business domain lives in `src/modules/{domain}/` with this layout:

```
{domain}/
├── entities/           # Domain entities, interfaces, DTOs
├── repository/         # Concrete repository implementation
├── useCases/
│   └── {action}/
│       ├── {Domain}{Action}UseCase.ts       # Extends UseCase<JobInterface>
│       ├── {Domain}{Action}JobInterface.ts  # Typed Job for this use case
│       ├── {domain}{Action}UseCaseRules.ts  # fastest-validator schema
│       └── index.ts
└── {domain}.manifest.ts # Stable use-case IDs, handlers, rules and repository bindings
```

Domain manifests and [`src/modules/applicationManifest.ts`](src/modules/applicationManifest.ts) are the only registration sources. Stable IDs in `STABLE_USE_CASE_IDS` and repository bindings in `STABLE_REPOSITORY_IDS` define the application contracts; renaming classes, rules variables or files does not change wiring.

**Sub-modules:** a top-level folder may group several related modules as sub-modules, each with its own `{area}.manifest.ts` following the same layout. Module keys are arbitrary strings and need not match use-case ID prefixes; HTTP routes, OpenAPI and the frontend resolve use cases by stable ID and are unaffected by how modules are grouped.

### Use Cases

Extend `UseCase` from [`src/lib/UseCase.ts`](src/lib/UseCase.ts):

```ts
export class UserCreateUseCase extends UseCase<UserCreateJobInterface> {
	static readonly permission: string = 'user.create' // omit for public use cases

	static async getPermissionValidationData(
		job,
		container
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: UserCreateJobInterface
	): Promise<UseCaseResponseInterface<User>> {
		// pure business logic — access repos via this.container.repositoryManager.get('user')
		// dispatch background jobs via this.container.services.jobService.dispatchUseCase(...)
		return {
			data: result,
			metadata: { attempts: job.getAttempts(), message: '...' }
		}
	}
}
```

**Startup validator** (`useCaseValidator`) fails fast: a use case with `static permission` MUST also have `static getPermissionValidationData()`. Public use cases declare neither.

### Validation

Rules files export a `UseCaseRules` object with keys `data`, `user`, `attempts`, `recaptchaResponse` — each being a `fastest-validator` schema validated against the matching `Job` property:

```ts
export const userCreateUseCaseRules: UseCaseRules = {
	data: {
		name: { type: 'string', empty: false, trim: true },
		email: { type: 'email', normalize: true },
		password: { type: 'password' } // custom alias: 12–128 chars, upper+lower+digit+special
	}
}
```

Custom aliases (`password`, `compare`, `multiAll`) live in [`src/services/validationAliases/`](src/services/validationAliases). The compiled validator instance is a singleton in [`src/services/validationService.ts`](src/services/validationService.ts) with internal schema caching.

### Repository Wiring

Repositories are registered with explicit bindings in the domain manifest.
Variants use `select(config)` to choose exactly one eligible binding:

```ts
defineRepositoryBinding({
	key: STABLE_REPOSITORY_IDS.user,
	provider: 'postgres',
	create: (client, container) => new UserRepository(client, container)
})
```

For example, `audit` has MongoDB/PostgreSQL bindings with predicates for
`AUDIT_PROVIDER`. Domain manifests are the only repository registration
source. [`src/core/repositoryManager.ts`](src/core/repositoryManager.ts)
instantiates the active binding from `DatabaseClientsMap`; zero or ambiguous
eligible bindings fail at initialization.

Database providers are registered in
[`src/infrastructure/providers/registry.ts`](src/infrastructure/providers/registry.ts),
with canonical names in `providerNames.ts` and explicit client maps in
`databaseManager.ts`. Queue infrastructure uses
[`src/types/queue/QueuePort.ts`](src/types/queue/QueuePort.ts) for neutral
dispatch and worker contracts and
[`src/infrastructure/queueProviders/registry.ts`](src/infrastructure/queueProviders/registry.ts)
for provider selection. Email providers use
[`src/services/email/providers/registry.ts`](src/services/email/providers/registry.ts).
Follow [`docs/adding-infrastructure.md`](docs/adding-infrastructure.md) for
the complete checklist.

### Dependency Container

[`src/core/dependencyContainer.ts`](src/core/dependencyContainer.ts) is a singleton with this shape:

```ts
container = {
	config, // convict schema (validated at import in src/services/config.ts)
	validator, // fastest-validator instance
	logger, // pino logger
	databaseManager, // postgres, redis, mongo clients
	repositoryManager, // .get('user'), .get('audit'), etc.
	utils,
	services: { auditService, jobService, emailService, transactionRunner },
	libs: { argon2, jwt, ms, crypto }
}
```

### Error Handling

Throw subclasses of `AppError` from [`src/errors/`](src/errors/):

| Class                  | HTTP Status | Use when                                               |
| ---------------------- | ----------- | ------------------------------------------------------ |
| `BadRequestError`      | 400         | Invalid input (passes `ValidationError[]` to response) |
| `UnauthorizedError`    | 401         | Missing/invalid authentication                         |
| `ForbiddenError`       | 403         | Authenticated but lacks permission                     |
| `NotFoundError`        | 404         | Resource not found                                     |
| `TooManyRequestsError` | 429         | Rate limit exceeded                                    |
| `AppError`             | any         | Base class for custom codes                            |

`errorMiddleware` catches all errors, logs with Pino, reports 500s to Sentry (if configured), writes audit events for security errors, and marks the Job as failed. Non-`AppError` throws are treated as 500s.

### Background Jobs

Dispatch from a use case via:

```ts
await this.container.services.jobService.dispatchUseCase(
	'emails',
	STABLE_USE_CASE_IDS.auth.sendPasswordResetEmail,
	job
)
```

The worker ([`src/worker.ts`](src/worker.ts)) routes by `jobType` in the payload: `'useCase'` resolves a semantic use-case ID through `applicationRegistry`, then instantiates it with `useCaseFactory`; `'jobScript'` → `jobScriptFactory`.

Valid queue names come from `QUEUE_NAMES` in [`src/infrastructure/queues.ts`](src/infrastructure/queues.ts). They currently include `['emails', 'maintenance']`. The active queue system is selected via `QUEUE_PROVIDER` (see `src/infrastructure/queueProviders/registry.ts`). `maintenance` runs `SagaReconcileJob` for stale saga forward recovery, compensation, and dead-lettering.

### Multi-Tenancy

- All tenant entities carry `organizationId`; repositories filter by it automatically. There is no SYSTEM scope — every organization and role is tenant-scoped.
- **`assertTenantScope(job, organizationId)` must be called as the first statement in `run()` for every use case that accepts an `organizationId` as a resource scope** (not an optional filter). It is in `src/lib/assertTenantScope.ts`; users are restricted to their own `membership.organization.id`. For read use cases with an optional `organizationId` filter, derive the effective value from `job.getUser().membership?.organization.id` instead of trusting the request body.
- `AUDIT_PROVIDER` must be in `DATABASE_PROVIDERS` (startup config validator enforces this).
- `JWT_SECRET` and `JWT_EXPIRES_IN` must be set or startup fails.

### Route Conventions

Public routes: `requestPayloadMiddleware → rateLimiterMiddleware → validationMiddleware → useCaseMiddleware`

Private routes: prefix router applies `authMiddleware → authLoggerMiddleware → rateLimiterMiddleware`, then per-route adds `requestPayloadMiddleware → permissionMiddleware → validationMiddleware → useCaseMiddleware`

**`permissionMiddleware` must only be used on use cases that declare `static permission`** — applying it to a public use case throws at runtime.

## Checklist for Adding a New Feature / Use Case

1. **Entities & DTOs:** Define interfaces in `src/modules/{domain}/entities/`.
2. **Repository (if new):** Implement the domain interface and register an explicit `{ key, provider, create }` binding in the domain manifest.
   - New modules must declare `kind: 'domain' | 'infrastructure'`, `audience: 'tenant' | 'platform' | 'internal'` and `consumes: []` (or the cross-module repository keys they legitimately need) in `defineModule`. `platform` modules may only declare `system.*` permissions; `tenant`/`internal` modules may not declare `system.*` permissions (startup-validated).
   - New cross-module repository access must be added to the module manifest's `consumes` list; use-case and job-script factories enforce it at runtime.
   - For `jobScript` repository access, extend `applicationManifest.platform.repositoryAccess`; do not create a second repository registry.
3. **Use Case folder (`src/modules/{domain}/useCases/{action}/`):**
   - `{Domain}{Action}JobInterface.ts`
   - `{domain}{Action}UseCaseRules.ts`
   - `{Domain}{Action}UseCase.ts` (include `static permission` and `static getPermissionValidationData()` if private)
   - `index.ts` exporting the domain implementation as needed
   - `{domain}.manifest.ts` with `defineUseCaseDescriptor()` for the stable ID, handler and rules
   - Add the domain manifest to `src/modules/applicationManifest.ts`
   - **Permission → role templates:** if the use case declares `static permission`, add the permission key to the appropriate template(s) in `src/modules/role/entities/tenantRoleTemplates.ts` (`TENANT_ROLE_TEMPLATES`). That file is the single source of truth shared by `OrganizationRepository.createWithOwnerBootstrap()` and `prisma/seed.ts` — decide which of `admin`/`editor`/`viewer` should hold it.
4. **Route:** Wire middleware chain in the corresponding router (never attach `permissionMiddleware` to public use cases).
5. **Tenant scope guard:** If the use case operates on a resource owned by an organization (i.e., it receives an `organizationId` that identifies whose resource to touch), call `assertTenantScope(job, organizationId)` from `src/lib/assertTenantScope.ts` as the **first statement** in `run()`, before any repository access. Users are blocked if the requested org differs from their token's org. For read use cases with an optional `organizationId` filter, derive the effective value from `membership?.organization.id` instead of using the request body directly — see `AuditListUseCase` as reference.
6. **API docs:** In non-production environments the API exposes Scalar docs at `/docs` and the OpenAPI spec at `/api/v1/openapi.json` (see `src/http/openapi/`). Add an entry to `OPERATIONS` in `src/http/openapi/openApiSpec.ts` for every new route (method, path with `:param` syntax relative to `/api/v1`, summary, tags, `useCaseId`, `authenticated` for private routes). Payload schemas come from the registered descriptor's rules — never duplicate them. Also add a Bruno request file under `bruno/{domain}/` mirroring an existing sibling `.bru`.
7. **Saga flows:** when adding a persisted saga type, update `src/modules/saga/sagaTypes.ts`, add or extend the reconciler handler in `src/jobScripts/SagaReconcileJob.ts`, and add focused reconciler tests. Keep forward-recovery steps and compensation semantics separate.
8. **Verification:** Run `npx vitest run <path-to-test>`, `npm test`, `npm run typecheck`, `npm run build`, `npm run lint`, and prettier on touched files before finishing.

## Agent Workflow & Token Optimization

- **Do not scan the whole repository:** Before searching globally, check `src/modules/applicationManifest.ts`, the domain manifests, and `prisma/schema.prisma` to understand available domains and models.
- For architectural exploration, impact analysis, or tracing call chains across modules, prefer `codebase-memory` MCP tools over reading multiple files manually: `trace_path` (call chains), `search_graph` / `search_code` (semantic search), `detect_changes` (impact analysis), `get_architecture` (high-level view), `query_graph` (Cypher queries).
- **Before creating new business logic or querying multiple repositories**, read `docs/domain-map.md` to check existing Use Cases that can be reused or composed.
- **Ignore heavy paths:** Never read `node_modules/`, `dist/`, `coverage/`, or historical files in `prisma/migrations/`.
- **Minimal diffs:** When modifying existing files, output only the relevant changes or targeted edits rather than rewriting entire files unless creating a new module.
- **No unsolicited refactoring:** Only modify files directly related to the requested task, unless fixing type errors required for `npm run typecheck` and `npm run build` to pass.

## Comments & Documentation Policy

- Always verify that comments and jsdoc agree with the edited code and its logic

## TypeScript & Database Conventions

- **Strict typing:** Never use `any` or `@ts-ignore`. Reuse Prisma generated types (`@/generated/prisma/client`; never import from `@prisma/client`) or domain entities instead of duplicating interfaces.
- **Multi-tenant isolation:** Every database query on tenant-scoped entities MUST enforce `organizationId` filtering through the repository layer—never bypass repositories from a Use Case.
- **Code style:** Follow Prettier rules strictly (tabs, no semicolons, single quotes, no trailing commas) so `npm run lint` passes on the first try.
- **Type checking & Build:** Always run `npm run typecheck` and `npm run build` (which checks both `tsconfig.vitest.json` and `tsconfig.build.json`) and fix all type errors before finishing a task or pushing.
- **Language:** Always write code, docs and comments in English to maintain consistency across the project.
