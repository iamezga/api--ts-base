import { describe, expect, it } from 'vitest'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { organizationManifest } from './organization.manifest'
import { OrganizationRepository } from './repository/OrganizationRepository'

describe('organization manifest repository bindings', () => {
	it('instantiates the bound repositories', () => {
		const container = createContainerMock()

		for (const binding of organizationManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				OrganizationRepository
			)
		}
	})
})
