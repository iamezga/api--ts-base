import { describe, expect, it } from 'vitest'
import {
	applicationManifest,
	applicationRegistry
} from '../applicationManifest'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { moduleManifest } from './module.manifest'
import { ModuleRepository } from './repository/ModuleRepository'

describe('module manifest', () => {
	it('composes all pilot use cases and their repositories', () => {
		expect(applicationManifest.modules).toHaveLength(11)
		expect(
			applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.module.get).id
		).toBe('module.get')
		expect(
			applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.module.list).id
		).toBe('module.list')
		expect(applicationRegistry.getRepository('module')).toBeDefined()
	})

	it('binds handlers, rules, and permission metadata in one descriptor', () => {
		const descriptor = applicationRegistry.getUseCase(
			STABLE_USE_CASE_IDS.module.get
		)

		expect(descriptor.handler.name).toBe('ModuleGetUseCase')
		expect(descriptor.rules).toBe(
			applicationRegistry.getRules(STABLE_USE_CASE_IDS.module.get)
		)
		expect(descriptor.permission).toBe('module.get')
		expect(
			applicationRegistry.getPermission(STABLE_USE_CASE_IDS.module.get)
		).toBe('module.get')
	})

	it('resolves stable semantic IDs through the registry', () => {
		expect(
			applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.module.get).id
		).toBe(STABLE_USE_CASE_IDS.module.get)
		expect(() =>
			applicationRegistry.getUseCase(
				'module.missing' as typeof STABLE_USE_CASE_IDS.module.get
			)
		).toThrow('Use case "module.missing" is not registered')
	})

	it('throws when resolving an unregistered repository', () => {
		expect(() => applicationRegistry.getRepository('missing')).toThrow(
			'Repository "missing" is not registered'
		)
	})

	it('instantiates the bound repository', () => {
		const container = createContainerMock()

		for (const binding of moduleManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				ModuleRepository
			)
		}
	})
})
