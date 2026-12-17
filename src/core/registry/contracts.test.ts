import { describe, expect, it } from 'vitest'
import { UseCase } from '@/lib/UseCase'
import {
	defineApplication,
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	isStableUseCaseId,
	RegistryValidationError,
	validateModuleManifest,
	type ModuleAudience,
	type ModuleKind,
	type StableRepositoryId,
	type UseCaseDescriptor
} from '.'

class TestUseCase extends UseCase {
	public async run() {
		return { data: {} }
	}
}

describe('module registry contracts', () => {
	it('accepts readonly literals and stable IDs', () => {
		const descriptor = defineUseCaseDescriptor({
			id: 'test.create',
			handler: TestUseCase,
			rules: { data: {} }
		})
		const repository = defineRepositoryBinding({
			key: 'test',
			provider: 'postgres',
			create: () => ({})
		})
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [descriptor],
			repositories: [repository]
		})

		expect(isStableUseCaseId(module.useCases[0].id)).toBe(true)
		expect(
			defineApplication({
				modules: [module],
				platform: { repositoryAccess: [] }
			}).modules
		).toHaveLength(1)
	})

	it('rejects uppercase, non-dot-separated, and malformed IDs', () => {
		expect(isStableUseCaseId('UserCreate')).toBe(false)
		expect(isStableUseCaseId('user.Create')).toBe(false)
		expect(isStableUseCaseId('user')).toBe(false)
		expect(isStableUseCaseId('user-create')).toBe(false)
	})

	it('accepts valid module kinds', () => {
		expect(
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: []
			}).kind
		).toBe('domain')
		expect(
			defineModule({
				key: 'test',
				kind: 'infrastructure',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: []
			}).kind
		).toBe('infrastructure')
	})

	it('rejects missing and invalid module kinds', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: undefined as unknown as ModuleKind,
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: []
			})
		).toThrow('Invalid kind "undefined" in module "test"')

		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'hybrid' as unknown as ModuleKind,
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: []
			})
		).toThrow('Invalid kind "hybrid" in module "test"')
	})

	it('accepts valid module audiences', () => {
		for (const audience of ['tenant', 'platform', 'internal'] as const) {
			expect(
				defineModule({
					key: 'test',
					kind: 'domain',
					audience,
					consumes: [],
					useCases: [],
					repositories: []
				}).audience
			).toBe(audience)
		}
	})

	it('rejects missing and invalid module audiences', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: undefined as unknown as ModuleAudience,
				consumes: [],
				useCases: [],
				repositories: []
			})
		).toThrow('Invalid audience "undefined" in module "test"')

		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'hybrid' as unknown as ModuleAudience,
				consumes: [],
				useCases: [],
				repositories: []
			})
		).toThrow('Invalid audience "hybrid" in module "test"')
	})

	it('enforces the audience permission boundary', () => {
		class SystemPermissionUseCase {
			static readonly permission = 'system.user.list'
			static async getPermissionValidationData() {
				return { schema: {}, data: {} }
			}
			async run() {
				return { data: {} }
			}
		}
		class TenantPermissionUseCase {
			static readonly permission = 'user.list'
			static async getPermissionValidationData() {
				return { schema: {}, data: {} }
			}
			async run() {
				return { data: {} }
			}
		}
		const systemDescriptor: UseCaseDescriptor = {
			id: 'system.user.list',
			handler: SystemPermissionUseCase,
			rules: { data: {} },
			permission: 'system.user.list'
		}
		const tenantDescriptor: UseCaseDescriptor = {
			id: 'test.list',
			handler: TenantPermissionUseCase,
			rules: { data: {} },
			permission: 'user.list'
		}

		expect(() =>
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'platform',
				consumes: [],
				useCases: [systemDescriptor],
				repositories: []
			})
		).not.toThrow()

		expect(() =>
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'platform',
				consumes: [],
				useCases: [tenantDescriptor],
				repositories: []
			})
		).toThrow(
			'Platform module "test" use-case "test.list" must declare a system.* permission'
		)

		for (const audience of ['tenant', 'internal'] as const) {
			expect(() =>
				defineModule({
					key: 'test',
					kind: 'domain',
					audience,
					consumes: [],
					useCases: [systemDescriptor],
					repositories: []
				})
			).toThrow(
				`Module "test" with audience "${audience}" cannot declare system.* permission "system.user.list"`
			)
		}

		expect(() =>
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'platform',
				consumes: [],
				useCases: [
					{
						id: 'test.public',
						handler: TestUseCase,
						rules: { data: {} }
					}
				],
				repositories: []
			})
		).not.toThrow()
	})

	it('rejects duplicate consumed repository keys', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: ['user', 'user'],
				useCases: [],
				repositories: []
			})
		).toThrow('Duplicate consumed repository key "user" in module "test"')
	})

	it('rejects modules that consume their own repositories', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: ['test'],
				useCases: [],
				repositories: [
					{
						key: 'test',
						provider: 'postgres',
						create: () => ({})
					}
				]
			})
		).toThrow('Module "test" cannot consume its own repository "test"')
	})

	it('rejects malformed consumes declarations', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: 'user' as unknown as readonly StableRepositoryId[],
				useCases: [],
				repositories: []
			})
		).toThrow('Invalid consumes in module "test": expected an array')

		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [42 as unknown as StableRepositoryId],
				useCases: [],
				repositories: []
			})
		).toThrow('Invalid consumed repository key "42" in module "test"')

		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: ['   '],
				useCases: [],
				repositories: []
			})
		).toThrow('Invalid consumed repository key "   " in module "test"')
	})

	it('rejects unknown consumed repository keys', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: ['missing'],
			useCases: [],
			repositories: []
		})

		expect(() =>
			defineApplication({
				modules: [module],
				platform: { repositoryAccess: [] }
			})
		).toThrow('Unknown consumed repository key "missing" in module "test"')
	})

	it('rejects unknown and duplicate platform repository keys', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				{
					key: 'test',
					provider: 'postgres',
					create: () => ({})
				}
			]
		})

		expect(() =>
			defineApplication({
				modules: [module],
				platform: { repositoryAccess: ['missing'] }
			})
		).toThrow('Unknown platform repository key "missing"')

		expect(() =>
			defineApplication({
				modules: [module],
				platform: { repositoryAccess: ['test', 'test'] }
			})
		).toThrow('Duplicate platform repository key "test"')
	})

	it('rejects malformed platform repository access declarations', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: []
		})

		expect(() =>
			defineApplication({
				modules: [module],
				platform: undefined as unknown as {
					repositoryAccess: readonly StableRepositoryId[]
				}
			})
		).toThrow('Platform repositoryAccess must be declared as an array')

		expect(() =>
			defineApplication({
				modules: [module],
				platform: {
					repositoryAccess: 'test' as unknown as readonly StableRepositoryId[]
				}
			})
		).toThrow('Platform repositoryAccess must be declared as an array')

		expect(() =>
			defineApplication({
				modules: [module],
				platform: {
					repositoryAccess: [42 as unknown as StableRepositoryId]
				}
			})
		).toThrow('Invalid platform repository key "42"')

		expect(() =>
			defineApplication({
				modules: [module],
				platform: { repositoryAccess: [''] }
			})
		).toThrow('Invalid platform repository key ""')
	})

	it('rejects duplicate use-case IDs within a module', () => {
		expect(() =>
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [
					{
						id: 'test.create',
						handler: TestUseCase,
						rules: { data: {} }
					},
					{
						id: 'test.create',
						handler: TestUseCase,
						rules: { data: {} }
					}
				],
				repositories: []
			})
		).toThrowError(
			new RegistryValidationError(
				'Duplicate use-case ID "test.create" in module "test"'
			)
		)
	})

	it('rejects duplicate use-case IDs across modules', () => {
		const first = defineModule({
			key: 'first',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [
				{ id: 'test.create', handler: TestUseCase, rules: { data: {} } }
			],
			repositories: []
		})
		const second = defineModule({
			key: 'second',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [
				{ id: 'test.create', handler: TestUseCase, rules: { data: {} } }
			],
			repositories: []
		})

		expect(() =>
			defineApplication({
				modules: [first, second],
				platform: { repositoryAccess: [] }
			})
		).toThrow('Duplicate use-case ID "test.create" in application')
	})

	it('rejects duplicate repository IDs across modules', () => {
		const first = defineModule({
			key: 'first',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				{
					key: 'test',
					provider: 'postgres',
					create: () => ({})
				}
			]
		})
		const second = defineModule({
			key: 'second',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				{
					key: 'test',
					provider: 'postgres',
					create: () => ({})
				}
			]
		})

		expect(() =>
			defineApplication({
				modules: [first, second],
				platform: { repositoryAccess: [] }
			})
		).toThrow('Duplicate repository ID "test" in application')
	})

	it('rejects unknown providers', () => {
		defineRepositoryBinding({
			key: 'test',
			// @ts-expect-error Intentional compile-time provider validation
			provider: 'sqlite',
			create: () => ({})
		})

		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: [
					{
						key: 'test',
						provider: 'sqlite',
						create: () => ({})
					}
				]
			})
		).toThrow()
	})

	it('allows alternative implementations for one repository key in a module', () => {
		const module = defineModule({
			key: 'audit',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				{
					key: 'audit',
					provider: 'mongo',
					create: () => ({})
				},
				{
					key: 'audit',
					provider: 'postgres',
					create: () => ({})
				}
			]
		})

		expect(module.repositories).toHaveLength(2)
	})

	it('rejects repository bindings with a non-function select predicate', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: [
					{
						key: 'test',
						provider: 'postgres',
						select: 'postgres',
						create: () => ({})
					}
				]
			})
		).toThrow(
			'Repository "test" in module "test" has a select predicate that is not a function'
		)
	})

	it('rejects private use cases without permission validation data', () => {
		expect(() =>
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [
					{
						id: 'test.create',
						handler: TestUseCase,
						rules: { data: {} },
						permission: 'test.create'
					}
				],
				repositories: []
			})
		).toThrow(
			'Use-case "test.create" declares permission="test.create" but is missing getPermissionValidationData()'
		)
	})

	it('rejects malformed stable IDs at compile time', () => {
		defineUseCaseDescriptor({
			// @ts-expect-error Stable use-case IDs must contain a dot
			id: 'test',
			handler: TestUseCase,
			rules: { data: {} }
		})

		defineUseCaseDescriptor({
			// @ts-expect-error Stable use-case IDs must be lowercase
			id: 'Test.Create',
			handler: TestUseCase,
			rules: { data: {} }
		})
	})

	it('rejects use-case IDs that are not stable at runtime', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [
					{
						id: 'INVALID',
						handler: TestUseCase,
						rules: { data: {} }
					} as unknown as UseCaseDescriptor
				],
				repositories: []
			})
		).toThrow('Invalid use-case ID "INVALID" in module "test"')
	})

	it('rejects use cases without a handler', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [
					{
						id: 'test.create',
						rules: { data: {} }
					} as unknown as UseCaseDescriptor
				],
				repositories: []
			})
		).toThrow('Use-case "test.create" in module "test" is missing a handler')
	})

	it('rejects manifest permission that differs from the handler permission', () => {
		class MismatchedPermissionUseCase {
			static readonly permission = 'test.other'
			static async getPermissionValidationData() {
				return { schema: {}, data: {} }
			}
			async run() {
				return { data: {} }
			}
		}

		expect(() =>
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [
					{
						id: 'test.create',
						handler: MismatchedPermissionUseCase,
						rules: { data: {} },
						permission: 'test.create'
					}
				],
				repositories: []
			})
		).toThrow(
			'Use-case "test.create" manifest permission="test.create" does not match handler permission="test.other"'
		)
	})

	it('accepts a private use case when manifest and handler permissions match', () => {
		class MatchingPermissionUseCase {
			static readonly permission = 'test.create'
			static async getPermissionValidationData() {
				return { schema: {}, data: {} }
			}
			async run() {
				return { data: {} }
			}
		}

		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [
				{
					id: 'test.create',
					handler: MatchingPermissionUseCase,
					rules: { data: {} },
					permission: 'test.create'
				}
			],
			repositories: []
		})

		expect(module.useCases).toHaveLength(1)
	})

	it('rejects public use cases whose handler declares a permission', () => {
		class PermissionedHandler {
			static readonly permission = 'test.create'
			async run() {
				return { data: {} }
			}
		}

		expect(() =>
			defineModule({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [
					{
						id: 'test.create',
						handler: PermissionedHandler,
						rules: { data: {} }
					}
				],
				repositories: []
			})
		).toThrow(
			'Use-case "test.create" is public in the manifest but handler declares permission="test.create"'
		)
	})

	it('rejects repository bindings missing required fields', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: [{ key: 'test' }]
			})
		).toThrow('Repository in module "test" is missing required binding fields')
	})

	it('rejects repository bindings with an invalid ID', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: [
					{
						key: '',
						provider: 'postgres',
						create: () => ({})
					}
				]
			})
		).toThrow('Invalid repository ID "" in module "test"')
	})

	it('rejects duplicate repository bindings for the same key and provider', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: [
					{
						key: 'test',
						provider: 'postgres',
						create: () => ({})
					},
					{
						key: 'test',
						provider: 'postgres',
						create: () => ({})
					}
				]
			})
		).toThrow(
			'Duplicate repository binding "test" for provider "postgres" in module "test"'
		)
	})

	it('rejects repository bindings without a factory', () => {
		expect(() =>
			validateModuleManifest({
				key: 'test',
				kind: 'domain',
				audience: 'tenant',
				consumes: [],
				useCases: [],
				repositories: [
					{
						key: 'test',
						provider: 'postgres',
						create: 42
					}
				]
			})
		).toThrow('Repository "test" in module "test" is missing a factory')
	})

	it('rejects repository entries without a string key in defineApplication', () => {
		const module = {
			key: 'test',
			kind: 'domain' as const,
			audience: 'tenant' as const,
			consumes: [],
			useCases: [],
			repositories: [
				{
					key: 42,
					provider: 'postgres',
					create: () => ({})
				}
			]
		}

		expect(() =>
			defineApplication({
				modules: [module],
				platform: { repositoryAccess: [] }
			})
		).toThrow('Invalid repository ID "42" in module "test"')
	})

	it('skips repository bindings whose key is not a string at registration time', () => {
		let reads = 0
		const sneaky = {
			get key() {
				reads += 1
				return reads <= 3 ? 'sneaky' : 42
			},
			provider: 'postgres',
			create: () => ({})
		}
		const module = {
			key: 'test',
			kind: 'domain' as const,
			audience: 'tenant' as const,
			consumes: [],
			useCases: [],
			repositories: [sneaky]
		}

		const application = defineApplication({
			modules: [module],
			platform: { repositoryAccess: [] }
		})

		expect(application.modules[0].repositories).toHaveLength(1)
	})
})
