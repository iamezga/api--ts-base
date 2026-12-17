import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS,
	STABLE_USE_CASE_IDS
} from '@/core/registry'
import { ModuleRepository } from './repository/ModuleRepository'
import { ModuleGetUseCase } from './useCases/get/ModuleGetUseCase'
import { moduleGetUseCaseRules } from './useCases/get/moduleGetUseCaseRules'
import { ModuleListUseCase } from './useCases/list/ModuleListUseCase'
import { moduleListUseCaseRules } from './useCases/list/moduleListUseCaseRules'

export const moduleManifest = defineModule({
	key: 'module',
	kind: 'domain',
	audience: 'tenant',
	consumes: [],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.module.get,
			handler: ModuleGetUseCase,
			rules: moduleGetUseCaseRules,
			permission: 'module.get'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.module.list,
			handler: ModuleListUseCase,
			rules: moduleListUseCaseRules,
			permission: 'module.list'
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.module,
			provider: 'postgres',
			create: (client, container) => new ModuleRepository(client, container)
		})
	]
})
