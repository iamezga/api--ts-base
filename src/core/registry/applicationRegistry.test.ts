import { describe, expect, it } from 'vitest'
import { createApplicationRegistry } from './applicationRegistry'
import { ModuleManifest } from './contracts'

describe('createApplicationRegistry', () => {
	it('skips malformed repository bindings', () => {
		const registry = createApplicationRegistry([
			{
				key: 'broken',
				kind: 'domain',
				consumes: [],
				useCases: [],
				repositories: [
					null,
					42,
					{ key: 42 },
					{ provider: 'postgres' },
					{ key: 'valid', provider: 'postgres', create: () => ({}) }
				]
			} as unknown as ModuleManifest
		])

		expect(registry.getWiringReport()).toEqual({
			moduleCount: 1,
			useCaseCount: 0,
			repositoryBindingCount: 1,
			repositoryCount: 1
		})
		expect(registry.getRepository('valid')).toEqual({
			key: 'valid',
			provider: 'postgres',
			create: expect.any(Function)
		})
	})

	it('returns the owning module for a registered use case', () => {
		const module = {
			key: 'test',
			kind: 'domain',
			consumes: [],
			useCases: [
				{
					id: 'test.create',
					handler: class {},
					rules: { data: {} }
				}
			],
			repositories: []
		} as unknown as ModuleManifest
		const registry = createApplicationRegistry([module])

		expect(registry.getUseCaseModule('test.create')).toBe(module)
	})

	it('throws when resolving the module of an unknown use case', () => {
		const registry = createApplicationRegistry([])

		expect(() => registry.getUseCaseModule('missing.id')).toThrow(
			'Module for use case "missing.id" is not registered'
		)
	})
})
