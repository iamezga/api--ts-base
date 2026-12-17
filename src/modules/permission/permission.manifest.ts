import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS
} from '@/core/registry'
import { STABLE_USE_CASE_IDS } from '@/core/registry/stableIds'
import { PermissionGetUseCase } from './useCases/get/PermissionGetUseCase'
import { permissionGetUseCaseRules } from './useCases/get/permissionGetUseCaseRules'
import { PermissionListUseCase } from './useCases/list/PermissionListUseCase'
import { permissionListUseCaseRules } from './useCases/list/permissionListUseCaseRules'
import { PermissionRepository } from './repository/PermissionRepository'

export const permissionManifest = defineModule({
	key: 'permission',
	kind: 'domain',
	audience: 'tenant',
	consumes: [],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.permission.get,
			handler: PermissionGetUseCase,
			rules: permissionGetUseCaseRules,
			permission: 'permission.get'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.permission.list,
			handler: PermissionListUseCase,
			rules: permissionListUseCaseRules,
			permission: 'permission.list'
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.permission,
			provider: 'postgres',
			create: (client, container) => new PermissionRepository(client, container)
		})
	]
})
