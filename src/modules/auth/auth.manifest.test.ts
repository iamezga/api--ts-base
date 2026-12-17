import { describe, expect, it } from 'vitest'
import { STABLE_REPOSITORY_IDS } from '@/core/registry'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { authManifest } from './auth.manifest'
import { PasswordRecoveryTokenRepository } from './repository/PasswordRecoveryTokenRepository'

describe('auth manifest repository bindings', () => {
	it('instantiates the bound repository for each key', () => {
		const container = createContainerMock()
		const expected = {
			[STABLE_REPOSITORY_IDS.passwordRecoveryToken]:
				PasswordRecoveryTokenRepository
		} as const

		for (const binding of authManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				expected[binding.key]
			)
		}
	})
})
