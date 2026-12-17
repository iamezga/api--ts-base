# Domain Map

Map of the modules, use cases and cross-module repository consumption in this
repository. Source of truth: `src/modules/*.manifest.ts` +
`src/core/registry/stableIds.ts`.

This is the **base API template**: auth, tenants (organizations), memberships,
static RBAC catalog, audit, sagas, queues and email — with no business model
(no billing, plans, invitations or public signup).

## Modules

| Module         | Kind             | Audience   | Repository bindings / consumes                                                            |
| -------------- | ---------------- | ---------- | ----------------------------------------------------------------------------------------- |
| `audit`        | `domain`         | `tenant`   | `audit` (mongo + postgres bindings)                                                       |
| `auth`         | `domain`         | `tenant`   | `passwordRecoveryToken`; consumes `user`, `organization`, `session`, `membership`, `saga` |
| `membership`   | `domain`         | `tenant`   | `membership`; consumes `organization`, `permission`, `role`, `session`, `user`            |
| `module`       | `domain`         | `tenant`   | `module`                                                                                  |
| `organization` | `domain`         | `tenant`   | `organization`; consumes `membership`, `session`                                          |
| `permission`   | `domain`         | `tenant`   | `permission`                                                                              |
| `role`         | `domain`         | `tenant`   | `role`; consumes `organization`                                                           |
| `saga`         | `infrastructure` | `internal` | `saga`                                                                                    |
| `session`      | `infrastructure` | `internal` | `session`                                                                                 |
| `task`         | `domain`         | `tenant`   | `task`                                                                                    |
| `user`         | `domain`         | `tenant`   | `user`; consumes `membership`                                                             |

`platform.repositoryAccess` (job scripts): `audit`, `membership`,
`organization`, `passwordRecoveryToken`, `saga`, `session`, `user`.

## Use cases

Legend: 🔒 private (permission) · 🌐 public · ⚙️ internal (dispatched by jobs,
no HTTP route).

### `auth`

| Use case                                        | Route / ID                                                                    | Notes                                  |
| ----------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------- |
| `AuthLoginUseCase`                              | 🌐 `POST /auth/login` · `auth.login`                                          | Auto-selects active membership         |
| `AuthLogoutUseCase`                             | 🔒 `POST /private/auth/logout` · `auth.logout`                                |                                        |
| `AuthRefreshUseCase`                            | 🌐 `POST /auth/refresh` · `auth.refresh`                                      |                                        |
| `AuthMeUseCase`                                 | 🔒 `GET /private/auth/me` · `auth.me`                                         | Self-service, no permission            |
| `AuthPasswordChangeUseCase`                     | 🔒 `POST /private/auth/password/change` · `auth.password.change`              | Self-service, no permission            |
| `AuthProfileUpdateUseCase`                      | 🔒 `PATCH /private/auth/profile` · `auth.profile.update`                      | Self-service, no permission            |
| `AuthSessionListUseCase`                        | 🔒 `GET /private/auth/sessions` · `auth.session.list`                         | Self-service, no permission            |
| `AuthSessionRevokeUseCase`                      | 🔒 `POST /private/auth/sessions/revoke` · `auth.session.revoke`               | Self-service, no permission            |
| `AuthSessionRevokeOthersUseCase`                | 🔒 `POST /private/auth/sessions/revoke-others` · `auth.session.revoke.others` | Self-service, no permission            |
| `AuthPasswordRecoveryRequestUseCase`            | 🌐 `POST /auth/password-recovery/request` · `auth.password.recovery.request`  | Dispatches `auth.email.password.reset` |
| `AuthPasswordRecoveryVerifyUseCase`             | 🌐 `POST /auth/password-recovery/verify` · `auth.password.recovery.verify`    |                                        |
| `AuthPasswordResetUseCase`                      | 🌐 `POST /auth/password-recovery/reset` · `auth.password.reset`               | Creates `auth.passwordReset.v1` saga   |
| `AuthSendPasswordResetEmailUseCase`             | ⚙️ `auth.email.password.reset`                                                | Emails queue                           |
| `AuthSendPasswordResetConfirmationEmailUseCase` | ⚙️ `auth.email.password.reset.confirmation`                                   | Emails queue                           |

### `user`

| Use case            | Route / ID                                    | Permission    |
| ------------------- | --------------------------------------------- | ------------- |
| `UserListUseCase`   | 🔒 `GET /private/user` · `user.list`          | `user.list`   |
| `UserCreateUseCase` | 🔒 `POST /private/user` · `user.create`       | `user.create` |
| `UserGetUseCase`    | 🔒 `GET /private/user/:id` · `user.get`       | `user.get`    |
| `UserUpdateUseCase` | 🔒 `PATCH /private/user/:id` · `user.update`  | `user.update` |
| `UserDeleteUseCase` | 🔒 `DELETE /private/user/:id` · `user.delete` | `user.delete` |

### `organization`

| Use case                    | Route / ID                                                   | Permission               |
| --------------------------- | ------------------------------------------------------------ | ------------------------ |
| `OrganizationListUseCase`   | 🔒 `GET /private/organization` · `organization.list`         | `organization.list`      |
| `OrganizationMineUseCase`   | 🔒 `GET /private/organization/mine` · `organization.mine`    | capability (active user) |
| `OrganizationCreateUseCase` | 🔒 `POST /private/organization` · `organization.create`      | capability (active user) |
| `OrganizationGetUseCase`    | 🔒 `GET /private/organization/:id` · `organization.get`      | `organization.get`       |
| `OrganizationUpdateUseCase` | 🔒 `PATCH /private/organization/:id` · `organization.update` | `organization.update`    |

`organization.create` atomically bootstraps org + tenant roles
(`tenantRoleTemplates`) + owner membership via
`OrganizationRepository.createWithOwnerBootstrap`.

### `membership`

| Use case                  | Route / ID                                                    | Permission          |
| ------------------------- | ------------------------------------------------------------- | ------------------- |
| `MembershipListUseCase`   | 🔒 `GET /private/membership` · `membership.list`              | `membership.list`   |
| `MembershipCreateUseCase` | 🔒 `POST /private/membership` · `membership.create`           | `membership.create` |
| `MembershipSelectUseCase` | 🔒 `GET /private/membership/select/:id` · `membership.select` | `membership.select` |
| `MembershipGetUseCase`    | 🔒 `GET /private/membership/:id` · `membership.get`           | `membership.get`    |
| `MembershipUpdateUseCase` | 🔒 `PATCH /private/membership/:id` · `membership.update`      | `membership.update` |

### `task` (example domain)

| Use case            | Route / ID                                    | Permission    |
| ------------------- | --------------------------------------------- | ------------- |
| `TaskListUseCase`   | 🔒 `GET /private/task` · `task.list`          | `task.list`   |
| `TaskCreateUseCase` | 🔒 `POST /private/task` · `task.create`       | `task.create` |
| `TaskGetUseCase`    | 🔒 `GET /private/task/:id` · `task.get`       | `task.get`    |
| `TaskUpdateUseCase` | 🔒 `PATCH /private/task/:id` · `task.update`  | `task.update` |
| `TaskDeleteUseCase` | 🔒 `DELETE /private/task/:id` · `task.delete` | `task.delete` |

### `module`, `role`, `permission` (read-only RBAC catalog)

| Use case                | Route / ID                                          | Permission        |
| ----------------------- | --------------------------------------------------- | ----------------- |
| `ModuleListUseCase`     | 🔒 `GET /private/module` · `module.list`            | `module.list`     |
| `ModuleGetUseCase`      | 🔒 `GET /private/module/:id` · `module.get`         | `module.get`      |
| `RoleListUseCase`       | 🔒 `GET /private/role` · `role.list`                | `role.list`       |
| `RoleGetUseCase`        | 🔒 `GET /private/role/:id` · `role.get`             | `role.get`        |
| `PermissionListUseCase` | 🔒 `GET /private/permission` · `permission.list`    | `permission.list` |
| `PermissionGetUseCase`  | 🔒 `GET /private/permission/:id` · `permission.get` | `permission.get`  |

Roles and permissions are a static catalog seeded by `prisma/seed.ts`
(`tenantRoleTemplates` for per-tenant admin/editor/viewer). There is no
role/permission CRUD and no SYSTEM scope.

### `audit`

| Use case           | Route / ID                                | Permission   |
| ------------------ | ----------------------------------------- | ------------ |
| `AuditListUseCase` | 🔒 `GET /private/audit` · `audit.list`    | `audit.list` |
| `AuditGetUseCase`  | 🔒 `GET /private/audit/:id` · `audit.get` | `audit.get`  |

### Infrastructure modules

- `saga` — persisted saga instances/steps (`auth.passwordReset.v1` is the only
  saga type; reconciled by `SagaReconcileJob` on the `maintenance` queue).
- `session` — Redis-backed sessions consumed by `authMiddleware`.

## Background jobs

| Job                     | Queue         | Purpose                                            |
| ----------------------- | ------------- | -------------------------------------------------- |
| `SagaReconcileJob`      | `maintenance` | Resumes/dead-letters stale sagas (password reset). |
| `CleanUpOldSessionsJob` | `maintenance` | Removes expired Redis sessions.                    |
| Email use cases         | `emails`      | Password reset + confirmation emails.              |
