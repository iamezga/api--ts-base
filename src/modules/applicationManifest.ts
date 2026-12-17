import { createApplicationRegistry, defineApplication } from '@/core/registry'
import { auditManifest } from './audit/audit.manifest'
import { authManifest } from './auth/auth.manifest'
import { membershipManifest } from './membership/membership.manifest'
import { moduleManifest } from './module/module.manifest'
import { organizationManifest } from './organization/organization.manifest'
import { permissionManifest } from './permission/permission.manifest'
import { roleManifest } from './role/role.manifest'
import { sagaManifest } from './saga/saga.manifest'
import { sessionManifest } from './session/session.manifest'
import { taskManifest } from './task/task.manifest'
import { userManifest } from './user/user.manifest'

export const applicationManifest = defineApplication({
	modules: [
		auditManifest,
		authManifest,
		membershipManifest,
		moduleManifest,
		organizationManifest,
		permissionManifest,
		roleManifest,
		sagaManifest,
		sessionManifest,
		taskManifest,
		userManifest
	],
	platform: {
		repositoryAccess: [
			'audit',
			'membership',
			'organization',
			'passwordRecoveryToken',
			'saga',
			'session',
			'user'
		]
	}
})

export const applicationRegistry = createApplicationRegistry(
	applicationManifest.modules
)
