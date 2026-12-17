import { describe, expect, it } from 'vitest'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { permissionManifest } from './permission.manifest'
import { PermissionRepository } from './repository/PermissionRepository'

describe('permission manifest repository bindings', () => {
	it('instantiates the bound repository', () => {
		const container = createContainerMock()

		for (const binding of permissionManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				PermissionRepository
			)
		}
	})
})
