export type StableUseCaseId = `${Lowercase<string>}.${Lowercase<string>}`

export type StableRepositoryId = string

export const STABLE_USE_CASE_IDS = {
	auth: {
		login: 'auth.login',
		logout: 'auth.logout',
		refresh: 'auth.refresh',
		me: 'auth.me',
		passwordChange: 'auth.password.change',
		profileUpdate: 'auth.profile.update',
		sessionList: 'auth.session.list',
		sessionRevoke: 'auth.session.revoke',
		sessionRevokeOthers: 'auth.session.revoke.others',
		passwordRecoveryRequest: 'auth.password.recovery.request',
		passwordRecoveryVerify: 'auth.password.recovery.verify',
		passwordReset: 'auth.password.reset',
		sendPasswordResetEmail: 'auth.email.password.reset',
		sendPasswordResetConfirmationEmail: 'auth.email.password.reset.confirmation'
	},
	audit: {
		get: 'audit.get',
		list: 'audit.list'
	},
	membership: {
		create: 'membership.create',
		get: 'membership.get',
		list: 'membership.list',
		update: 'membership.update',
		select: 'membership.select'
	},
	module: {
		get: 'module.get',
		list: 'module.list'
	},
	organization: {
		create: 'organization.create',
		get: 'organization.get',
		list: 'organization.list',
		mine: 'organization.mine',
		update: 'organization.update'
	},
	permission: {
		get: 'permission.get',
		list: 'permission.list'
	},
	role: {
		get: 'role.get',
		list: 'role.list'
	},
	task: {
		create: 'task.create',
		delete: 'task.delete',
		get: 'task.get',
		list: 'task.list',
		update: 'task.update'
	},
	user: {
		create: 'user.create',
		delete: 'user.delete',
		get: 'user.get',
		list: 'user.list',
		update: 'user.update'
	}
} as const satisfies Record<string, Record<string, StableUseCaseId>>

export const STABLE_REPOSITORY_IDS = {
	audit: 'audit',
	membership: 'membership',
	module: 'module',
	organization: 'organization',
	passwordRecoveryToken: 'passwordRecoveryToken',
	permission: 'permission',
	role: 'role',
	saga: 'saga',
	session: 'session',
	task: 'task',
	user: 'user'
} as const satisfies Record<string, StableRepositoryId>
