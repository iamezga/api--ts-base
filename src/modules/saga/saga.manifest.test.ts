import { STABLE_REPOSITORY_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { instantiateRepositoryBinding } from '@/test-utils/mocks'
import { PostgresSagaRepository } from './repository/PostgresSagaRepository'
import { sagaManifest } from './saga.manifest'

describe('saga manifest', () => {
	it('registers the postgres saga repository without use cases', () => {
		expect(sagaManifest.useCases).toEqual([])
		expect(
			applicationRegistry.getRepository(STABLE_REPOSITORY_IDS.saga)
		).toBeDefined()
		expect(
			instantiateRepositoryBinding(sagaManifest.repositories[0])
		).toBeInstanceOf(PostgresSagaRepository)
	})
})
