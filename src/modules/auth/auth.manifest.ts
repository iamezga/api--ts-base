import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS,
	STABLE_USE_CASE_IDS
} from '@/core/registry'
import { AuthLoginUseCase } from './useCases/login/AuthLoginUseCase'
import { authLoginUseCaseRules } from './useCases/login/authLoginUseCaseRules'
import { AuthLogoutUseCase } from './useCases/logout/AuthLogoutUseCase'
import { authLogoutUseCaseRules } from './useCases/logout/authLogoutUseCaseRules'
import { AuthMeUseCase } from './useCases/me/AuthMeUseCase'
import { authMeUseCaseRules } from './useCases/me/authMeUseCaseRules'
import { AuthPasswordRecoveryRequestUseCase } from './useCases/passwordRecoveryRequest/AuthPasswordRecoveryRequestUseCase'
import { authPasswordRecoveryRequestUseCaseRules } from './useCases/passwordRecoveryRequest/authPasswordRecoveryRequestUseCaseRules'
import { AuthPasswordRecoveryVerifyUseCase } from './useCases/passwordRecoveryVerify/AuthPasswordRecoveryVerifyUseCase'
import { authPasswordRecoveryVerifyUseCaseRules } from './useCases/passwordRecoveryVerify/authPasswordRecoveryVerifyUseCaseRules'
import { AuthPasswordResetUseCase } from './useCases/passwordReset/AuthPasswordResetUseCase'
import { authPasswordResetUseCaseRules } from './useCases/passwordReset/authPasswordResetUseCaseRules'
import { AuthPasswordChangeUseCase } from './useCases/passwordChange/AuthPasswordChangeUseCase'
import { authPasswordChangeUseCaseRules } from './useCases/passwordChange/authPasswordChangeUseCaseRules'
import { AuthProfileUpdateUseCase } from './useCases/profileUpdate/AuthProfileUpdateUseCase'
import { authProfileUpdateUseCaseRules } from './useCases/profileUpdate/authProfileUpdateUseCaseRules'
import { AuthRefreshUseCase } from './useCases/refresh/AuthRefreshUseCase'
import { authRefreshUseCaseRules } from './useCases/refresh/authRefreshUseCaseRules'
import { AuthSessionListUseCase } from './useCases/sessionList/AuthSessionListUseCase'
import { authSessionListUseCaseRules } from './useCases/sessionList/authSessionListUseCaseRules'
import { AuthSessionRevokeUseCase } from './useCases/sessionRevoke/AuthSessionRevokeUseCase'
import { authSessionRevokeUseCaseRules } from './useCases/sessionRevoke/authSessionRevokeUseCaseRules'
import { AuthSessionRevokeOthersUseCase } from './useCases/sessionRevokeOthers/AuthSessionRevokeOthersUseCase'
import { authSessionRevokeOthersUseCaseRules } from './useCases/sessionRevokeOthers/authSessionRevokeOthersUseCaseRules'
import { AuthSendPasswordResetConfirmationEmailUseCase } from './useCases/sendPasswordResetConfirmationEmail/AuthSendPasswordResetConfirmationEmailUseCase'
import { AuthSendPasswordResetEmailUseCase } from './useCases/sendPasswordResetEmail/AuthSendPasswordResetEmailUseCase'
import { PasswordRecoveryTokenRepository } from './repository/PasswordRecoveryTokenRepository'

export const authManifest = defineModule({
	key: 'auth',
	kind: 'domain',
	audience: 'tenant',
	consumes: [
		STABLE_REPOSITORY_IDS.user,
		STABLE_REPOSITORY_IDS.organization,
		STABLE_REPOSITORY_IDS.session,
		STABLE_REPOSITORY_IDS.membership,
		STABLE_REPOSITORY_IDS.saga
	],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.passwordChange,
			handler: AuthPasswordChangeUseCase,
			rules: authPasswordChangeUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.profileUpdate,
			handler: AuthProfileUpdateUseCase,
			rules: authProfileUpdateUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.sessionList,
			handler: AuthSessionListUseCase,
			rules: authSessionListUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.sessionRevoke,
			handler: AuthSessionRevokeUseCase,
			rules: authSessionRevokeUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.sessionRevokeOthers,
			handler: AuthSessionRevokeOthersUseCase,
			rules: authSessionRevokeOthersUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.login,
			handler: AuthLoginUseCase,
			rules: authLoginUseCaseRules,
			permission: 'auth.login'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.logout,
			handler: AuthLogoutUseCase,
			rules: authLogoutUseCaseRules,
			permission: 'auth.logout'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.refresh,
			handler: AuthRefreshUseCase,
			rules: authRefreshUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.me,
			handler: AuthMeUseCase,
			rules: authMeUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.passwordRecoveryRequest,
			handler: AuthPasswordRecoveryRequestUseCase,
			rules: authPasswordRecoveryRequestUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.passwordRecoveryVerify,
			handler: AuthPasswordRecoveryVerifyUseCase,
			rules: authPasswordRecoveryVerifyUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.passwordReset,
			handler: AuthPasswordResetUseCase,
			rules: authPasswordResetUseCaseRules
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.sendPasswordResetEmail,
			handler: AuthSendPasswordResetEmailUseCase,
			rules: { data: {} }
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.auth.sendPasswordResetConfirmationEmail,
			handler: AuthSendPasswordResetConfirmationEmailUseCase,
			rules: { data: {} }
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.passwordRecoveryToken,
			provider: 'redis',
			create: (client, container) =>
				new PasswordRecoveryTokenRepository(client, container)
		})
	]
})
