import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS
} from '@/core/registry'
import { STABLE_USE_CASE_IDS } from '@/core/registry/stableIds'
import { TaskRepository } from './repository/TaskRepository'
import { TaskCreateUseCase } from './useCases/create/TaskCreateUseCase'
import { taskCreateUseCaseRules } from './useCases/create/taskCreateUseCaseRules'
import { TaskDeleteUseCase } from './useCases/delete/TaskDeleteUseCase'
import { taskDeleteUseCaseRules } from './useCases/delete/taskDeleteUseCaseRules'
import { TaskGetUseCase } from './useCases/get/TaskGetUseCase'
import { taskGetUseCaseRules } from './useCases/get/taskGetUseCaseRules'
import { TaskListUseCase } from './useCases/list/TaskListUseCase'
import { taskListUseCaseRules } from './useCases/list/taskListUseCaseRules'
import { TaskUpdateUseCase } from './useCases/update/TaskUpdateUseCase'
import { taskUpdateUseCaseRules } from './useCases/update/taskUpdateUseCaseRules'

export const taskManifest = defineModule({
	key: 'task',
	kind: 'domain',
	audience: 'tenant',
	consumes: [],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.task.create,
			handler: TaskCreateUseCase,
			rules: taskCreateUseCaseRules,
			permission: 'task.create'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.task.list,
			handler: TaskListUseCase,
			rules: taskListUseCaseRules,
			permission: 'task.list'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.task.get,
			handler: TaskGetUseCase,
			rules: taskGetUseCaseRules,
			permission: 'task.get'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.task.update,
			handler: TaskUpdateUseCase,
			rules: taskUpdateUseCaseRules,
			permission: 'task.update'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.task.delete,
			handler: TaskDeleteUseCase,
			rules: taskDeleteUseCaseRules,
			permission: 'task.delete'
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.task,
			provider: 'postgres',
			create: (client, container) => new TaskRepository(client, container)
		})
	]
})
