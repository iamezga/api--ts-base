import { describe, expect, it } from 'vitest'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { userManifest } from './user.manifest'
import { UserRepository } from './repository/UserRepository'

describe('user manifest repository bindings', () => {
	it('instantiates the bound repository', () => {
		const container = createContainerMock()

		for (const binding of userManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				UserRepository
			)
		}
	})
})
