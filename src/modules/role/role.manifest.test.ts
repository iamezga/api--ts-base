import { describe, expect, it } from 'vitest'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { roleManifest } from './role.manifest'
import { RoleRepository } from './repository/RoleRepository'

describe('role manifest repository bindings', () => {
	it('instantiates the bound repository', () => {
		const container = createContainerMock()

		for (const binding of roleManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				RoleRepository
			)
		}
	})
})
