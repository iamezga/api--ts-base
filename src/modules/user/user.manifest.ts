import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS
} from '@/core/registry'
import { STABLE_USE_CASE_IDS } from '@/core/registry/stableIds'
import { UserCreateUseCase } from './useCases/create/UserCreateUseCase'
import { userCreateUseCaseRules } from './useCases/create/userCreateUseCaseRules'
import { UserDeleteUseCase } from './useCases/delete/UserDeleteUseCase'
import { userDeleteUseCaseRules } from './useCases/delete/userDeleteUseCaseRules'
import { UserGetUseCase } from './useCases/get/UserGetUseCase'
import { userGetUseCaseRules } from './useCases/get/userGetUseCaseRules'
import { UserListUseCase } from './useCases/list/UserListUseCase'
import { userListUseCaseRules } from './useCases/list/userListUseCaseRules'
import { UserUpdateUseCase } from './useCases/update/UserUpdateUseCase'
import { userUpdateUseCaseRules } from './useCases/update/userUpdateUseCaseRules'
import { UserRepository } from './repository/UserRepository'

export const userManifest = defineModule({
	key: 'user',
	kind: 'domain',
	audience: 'tenant',
	consumes: [STABLE_REPOSITORY_IDS.membership],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.user.create,
			handler: UserCreateUseCase,
			rules: userCreateUseCaseRules,
			permission: 'user.create'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.user.delete,
			handler: UserDeleteUseCase,
			rules: userDeleteUseCaseRules,
			permission: 'user.delete'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.user.get,
			handler: UserGetUseCase,
			rules: userGetUseCaseRules,
			permission: 'user.get'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.user.list,
			handler: UserListUseCase,
			rules: userListUseCaseRules,
			permission: 'user.list'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.user.update,
			handler: UserUpdateUseCase,
			rules: userUpdateUseCaseRules,
			permission: 'user.update'
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.user,
			provider: 'postgres',
			create: (client, container) => new UserRepository(client, container)
		})
	]
})
