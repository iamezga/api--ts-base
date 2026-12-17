import { describe, expect, it } from 'vitest'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { membershipManifest } from './membership.manifest'
import { MembershipRepository } from './repository/MembershipRepository'

describe('membership manifest repository bindings', () => {
	it('instantiates the bound repository', () => {
		const container = createContainerMock()

		for (const binding of membershipManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				MembershipRepository
			)
		}
	})
})
