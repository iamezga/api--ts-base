import { describe, expect, it } from 'vitest'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { sessionManifest } from './session.manifest'
import { SessionRepository } from './repository/SessionRepository'

describe('session manifest repository bindings', () => {
	it('instantiates the bound repository', () => {
		const container = createContainerMock()

		for (const binding of sessionManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				SessionRepository
			)
		}
	})
})
