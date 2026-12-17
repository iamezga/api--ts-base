import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS
} from '@/core/registry'
import { STABLE_USE_CASE_IDS } from '@/core/registry/stableIds'
import { RoleGetUseCase } from './useCases/get/RoleGetUseCase'
import { roleGetUseCaseRules } from './useCases/get/roleGetUseCaseRules'
import { RoleListUseCase } from './useCases/list/RoleListUseCase'
import { roleListUseCaseRules } from './useCases/list/roleListUseCaseRules'
import { RoleRepository } from './repository/RoleRepository'

export const roleManifest = defineModule({
	key: 'role',
	kind: 'domain',
	audience: 'tenant',
	consumes: [STABLE_REPOSITORY_IDS.organization],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.role.get,
			handler: RoleGetUseCase,
			rules: roleGetUseCaseRules,
			permission: 'role.get'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.role.list,
			handler: RoleListUseCase,
			rules: roleListUseCaseRules,
			permission: 'role.list'
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.role,
			provider: 'postgres',
			create: (client, container) => new RoleRepository(client, container)
		})
	]
})
