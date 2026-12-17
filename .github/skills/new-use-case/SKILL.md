---
name: new-use-case
description: 'Create a new complete Use Case (HTTP or internal/worker) following the Clean Architecture of the project.'
argument-hint: '[domain] [action] [HTTP private/public | worker] - description'
disable-model-invocation: true
---

Create a new Use Case for the requested domain and action: **${input:description:Ex. Membership domain, Subscribe action (private HTTP POST) to sign up for a membership}**

Before writing code, read `docs/domain-map.md` (if it exists) to check which repositories and other use cases already exist and can be reused.

## Mandatory steps to execute

1. **Identify the type of trigger:**
   - **Private HTTP Use Case:** Requires `static readonly permission = '{domain}.{action}'`, the `static getPermissionValidationData()` method, and `permissionMiddleware` on the route.
   - **Public HTTP use case:** Do NOT declare `static permission` or `getPermissionValidationData()`, and do NOT apply `permissionMiddleware` on the route (it throws at runtime on public use cases).
   - **Internal / Worker use case:** Invoked via `jobService.dispatchUseCase(...)` or from another use case. It has no HTTP path and no `permission`.

2. **Create the structure in `src/modules/{domain}/useCases/{action}/`:**
   - `{Domain}{Action}JobInterface.ts`: Extends `JobInterface` by strictly typing `getData()` (and `user` if private).
   - `{domain}{Action}UseCaseRules.ts`: Exports a `UseCaseRules` object (`data`, `user`, `attempts`, `recaptchaResponse` keys) using `fastest-validator` schemas. String fields need `empty: false`; reuse custom aliases (`password`, `compare`, `multiAll`) from `src/services/validationAliases` when applicable.
   - `{Domain}{Action}UseCase.ts`: Extends `UseCase<{Domain}{Action}JobInterface>`. Orchestrate repositories via `this.container.repositoryManager.get(...)` and dispatch background jobs via `this.container.services.jobService.dispatchUseCase(...)` if applicable. **If the use case operates on a resource owned by an organization (i.e., it receives an `organizationId` that scopes a write or mutation), call `assertTenantScope(job, organizationId)` from `@/lib/assertTenantScope` as the first statement in `run()`, before any repository access.** For read use cases with an optional `organizationId` filter, derive the effective value from `job.getUser().membership?.organization.id` for TENANT users (see `AuditListUseCase` as the reference implementation).
   - `index.ts`: Re-export the JobInterface, the UseCase and the rules (`export * from ...`).

3. **Register the use case:**
   - Add a stable ID under the domain key in `STABLE_USE_CASE_IDS` (`src/core/registry/stableIds.ts`).
   - Register the handler, rules and permission/module metadata with `defineUseCaseDescriptor()` in `src/modules/{domain}/{domain}.manifest.ts` (`moduleKey`, `tenantScoped: true` for tenant modules).
   - Add the domain manifest to `src/modules/applicationManifest.ts`.
   - If a new repository is needed, implement it under `src/modules/{domain}/repository/` and register an explicit `{ key, provider, create }` binding via `defineRepositoryBinding()` in the domain manifest.

4. **Wire the HTTP route (HTTP triggers only):**
   - Routes live in `src/http/routes/v1/{domain}/` (`{domain}PrivateRoutes.ts` / `{domain}PublicRoutes.ts`).
   - Private module routes chain: `requestPayloadMiddleware` → `moduleGuard('{moduleKey}')` → `permissionMiddleware(useCase)` → `validationMiddleware(useCase)` → `useCaseMiddleware(useCase)`.
   - Public routes omit `permissionMiddleware` and `moduleGuard` as appropriate.
   - Resolve the use case handler with `applicationRegistry.getUseCase(STABLE_USE_CASE_IDS...)` — never instantiate it directly in the router.

5. **Update OpenAPI docs (HTTP triggers only):**
   - Add an entry to `OPERATIONS` in `src/http/openapi/openApiSpec.ts` (method, `:param` path relative to `/api/v1`, summary, tags, `useCaseId`, `authenticated`). Payload schemas come from the registered descriptor's rules — never duplicate them.

6. **Update seed data when needed:**
   - If the use case introduces a new permission, module or role capability, update `prisma/seed.ts` so tenants get the right `RolePermission`/`MembershipModule` rows.

7. **Verify:**
   - Update `docs/domain-map.md` with the new use case, its trigger, its effects and whether it carries 🛡️ (`assertTenantScope`).
   - Run `npx vitest run <related-tests>`, `npm run typecheck` and `npm run build`.
   - When finished, instruct the user to call `@tester` to generate the unit tests.
