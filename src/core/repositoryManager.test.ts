import type { ModuleManifest } from '@/core/registry/contracts'
import type { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { auditManifest } from '@/modules/audit/audit.manifest'
import { config } from '@/services/config'
import { createContainerMock } from '@/test-utils/mocks'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineModule, defineRepositoryBinding } from './registry'
import {
	createRepositoryManager,
	getRepositoryManager,
	resetRepositoryManager,
	setDependencyContainerForRepositoryManager
} from './repositoryManager'

vi.mock('@/modules/applicationManifest', () => ({
	applicationManifest: { modules: [] }
}))

vi.mock('@/infrastructure/databaseManager', async importOriginal => {
	const actual =
		await importOriginal<typeof import('@/infrastructure/databaseManager')>()
	return {
		...actual,
		databaseManager: {
			...actual.databaseManager,
			getAll: vi.fn(() => ({}) as DatabaseClientsMap)
		}
	}
})

describe('RepositoryManager', () => {
	const container = createContainerMock()
	let clients: DatabaseClientsMap

	beforeEach(() => {
		resetRepositoryManager()
		config.set('audit.provider', 'postgres')
		clients = {
			postgres: { id: 'postgres' } as unknown as DatabaseClientsMap['postgres'],
			mongo: {
				id: 'mongo',
				collection: vi.fn(() => ({}))
			} as unknown as DatabaseClientsMap['mongo'],
			redis: { id: 'redis' } as unknown as DatabaseClientsMap['redis']
		}
	})

	it('creates a repository from an explicit manifest binding', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'module',
					provider: 'postgres',
					create: (client, container) => ({ client, container })
				})
			]
		})

		const manager = createRepositoryManager(clients, container, [module])
		const repository = manager.get('module')

		expect(repository).toMatchObject({ client: clients.postgres, container })
	})

	it('filters bindings with a manifest selector', () => {
		const redisRepository = { provider: 'redis' }
		const postgresRepository = { provider: 'postgres' }
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'module',
					provider: 'redis',
					select: currentConfig =>
						currentConfig.get('audit.provider') === 'redis',
					create: () => redisRepository
				}),
				defineRepositoryBinding({
					key: 'module',
					provider: 'postgres',
					select: currentConfig =>
						currentConfig.get('audit.provider') === 'postgres',
					create: () => postgresRepository
				})
			]
		})

		config.set('audit.provider', 'postgres')
		const manager = createRepositoryManager(clients, container, [module])

		expect(manager.get('module')).toBe(postgresRepository)
	})

	it('throws when no binding selector matches', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'module',
					provider: 'postgres',
					select: () => false,
					create: () => ({})
				})
			]
		})

		expect(() => createRepositoryManager(clients, container, [module])).toThrow(
			'Repository "module" has no binding eligible for the current config'
		)
	})

	it('throws when multiple bindings are eligible', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'module',
					provider: 'postgres',
					select: () => true,
					create: () => ({})
				}),
				defineRepositoryBinding({
					key: 'module',
					provider: 'redis',
					select: () => true,
					create: () => ({})
				})
			]
		})

		expect(() => createRepositoryManager(clients, container, [module])).toThrow(
			'Repository "module" has ambiguous binding selection'
		)
	})

	it('throws when multiple bindings are eligible even if a client is missing', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'module',
					provider: 'postgres',
					select: () => true,
					create: () => ({})
				}),
				defineRepositoryBinding({
					key: 'module',
					provider: 'redis',
					select: () => true,
					create: () => ({})
				})
			]
		})
		const clientsWithoutRedis = {
			...clients,
			redis: undefined as unknown as DatabaseClientsMap['redis']
		}

		expect(() =>
			createRepositoryManager(clientsWithoutRedis, container, [module])
		).toThrow('Repository "module" has ambiguous binding selection')
	})

	it('throws when the provider client is missing', () => {
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'user',
					provider: 'postgres',
					create: () => ({})
				})
			]
		})
		const manager = createRepositoryManager(
			{
				...clients,
				postgres: undefined as unknown as DatabaseClientsMap['postgres']
			},
			container,
			[module]
		)

		expect(() => manager.get('user')).toThrow(
			'Repository "user" is not available for provider "postgres"'
		)
	})

	it('selects exactly one audit implementation', () => {
		const postgresAudit = { provider: 'postgres' }
		const mongoAudit = { provider: 'mongo' }
		const module = defineModule({
			key: 'audit',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'audit',
					provider: 'mongo',
					select: currentConfig =>
						currentConfig.get('audit.provider') === 'mongo',
					create: () => mongoAudit
				}),
				defineRepositoryBinding({
					key: 'audit',
					provider: 'postgres',
					select: currentConfig =>
						currentConfig.get('audit.provider') === 'postgres',
					create: () => postgresAudit
				})
			]
		})

		const manager = createRepositoryManager(clients, container, [module])
		expect(manager.get('audit')).toBe(postgresAudit)
	})

	it.each(['postgres', 'mongo'] as const)(
		'resolves the audit manifest for %s',
		provider => {
			config.set('audit.provider', provider)
			const manager = createRepositoryManager(clients, container, [
				auditManifest
			])

			expect(manager.get('audit')).toBeDefined()
		}
	)

	it('rejects an unsupported audit provider', () => {
		config.set('audit.provider', 'redis')
		const module = defineModule({
			key: 'audit',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'audit',
					provider: 'mongo',
					select: currentConfig =>
						currentConfig.get('audit.provider') === 'mongo',
					create: () => ({})
				}),
				defineRepositoryBinding({
					key: 'audit',
					provider: 'postgres',
					select: currentConfig =>
						currentConfig.get('audit.provider') === 'postgres',
					create: () => ({})
				})
			]
		})

		expect(() => createRepositoryManager(clients, container, [module])).toThrow(
			'Repository "audit" has no binding eligible for the current config (declared providers: mongo, postgres)'
		)
	})

	it('resolves an instantiated repository even if its selector stops matching', () => {
		const moduleRepository = { name: 'module' }
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'module',
					provider: 'postgres',
					select: currentConfig =>
						currentConfig.get('audit.provider') === 'postgres',
					create: () => moduleRepository
				})
			]
		})

		config.set('audit.provider', 'postgres')
		const manager = createRepositoryManager(clients, container, [module])
		config.set('audit.provider', 'mongo')

		expect(manager.get('module')).toBe(moduleRepository)
	})

	it('throws for an unbound logical repository', () => {
		const manager = createRepositoryManager(clients, container, [])
		expect(() => manager.get('module')).toThrow(
			'Repository "module" is not bound'
		)
	})

	it('skips malformed repository bindings', () => {
		const module: ModuleManifest = {
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				null,
				'not-a-binding',
				{ provider: 'postgres', create: () => ({}) },
				{ key: 'user', create: () => ({}) },
				{ key: 'user', provider: 'postgres' },
				{ key: 42, provider: 'postgres', create: () => ({}) },
				{ key: 'user', provider: 42, create: () => ({}) },
				{ key: 'user', provider: 'unknown', create: () => ({}) },
				{ key: 'user', provider: 'postgres', create: 'nope' }
			]
		}

		const manager = createRepositoryManager(clients, container, [module])

		expect(() => manager.get('module')).toThrow(
			'Repository "module" is not bound'
		)
		expect(() => manager.get('user')).toThrow('Repository "user" is not bound')
	})

	it('returns all instantiated repositories via getAll', () => {
		const moduleRepository = { name: 'module' }
		const userRepository = { name: 'user' }
		const module = defineModule({
			key: 'test',
			kind: 'domain',
			audience: 'tenant',
			consumes: [],
			useCases: [],
			repositories: [
				defineRepositoryBinding({
					key: 'module',
					provider: 'postgres',
					create: () => moduleRepository
				}),
				defineRepositoryBinding({
					key: 'user',
					provider: 'postgres',
					create: () => userRepository
				})
			]
		})

		const manager = createRepositoryManager(clients, container, [module])

		expect(manager.getAll()).toEqual({
			module: moduleRepository,
			user: userRepository
		})
	})

	it('throws when the dependency container is not initialized', () => {
		expect(() => getRepositoryManager()).toThrow(
			'dependency container not initialized'
		)
	})

	it('creates and caches the singleton repository manager', () => {
		setDependencyContainerForRepositoryManager(container)

		const first = getRepositoryManager()
		const second = getRepositoryManager()

		expect(second).toBe(first)
	})
})
