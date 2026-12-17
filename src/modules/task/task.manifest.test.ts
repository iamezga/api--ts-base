import { applicationRegistry } from '@/modules/applicationManifest'
import { instantiateRepositoryBinding } from '@/test-utils/mocks'
import { taskManifest } from './task.manifest'
import { TaskRepository } from './repository/TaskRepository'
import { STABLE_REPOSITORY_IDS, STABLE_USE_CASE_IDS } from '@/core/registry'

describe('task manifest', () => {
	it('registers all task use cases with permissions and domain kind', () => {
		expect(taskManifest.kind).toBe('domain')
		expect(taskManifest.useCases.map(useCase => useCase.id)).toEqual([
			STABLE_USE_CASE_IDS.task.create,
			STABLE_USE_CASE_IDS.task.list,
			STABLE_USE_CASE_IDS.task.get,
			STABLE_USE_CASE_IDS.task.update,
			STABLE_USE_CASE_IDS.task.delete
		])

		for (const useCase of taskManifest.useCases) {
			expect(useCase.permission).toBe(useCase.id)
		}
	})

	it('registers the task repository binding', () => {
		expect(
			applicationRegistry.getRepository(STABLE_REPOSITORY_IDS.task)
		).toBeDefined()
		expect(
			instantiateRepositoryBinding(taskManifest.repositories[0])
		).toBeInstanceOf(TaskRepository)
	})
})
