import { vi } from 'vitest'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { Module } from '../../entities/Module'
import { ModuleListJobInterface } from './ModuleListJobInterface'
import { ModuleListUseCase } from './ModuleListUseCase'
import { createRepositoryManagerMock } from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('ModuleListUseCase', () => {
	const moduleRepo = { findMany: vi.fn() }

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({ module: moduleRepo })
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown> = {}
	): ModuleListJobInterface =>
		({
			getData: () => data,
			getAttempts: () => 1,
			getUser: () => ({})
		}) as unknown as ModuleListJobInterface

	const mockModule: Module = {
		id: 'mod1',
		key: 'users',
		label: 'User Management',
		active: true,
		createdAt: new Date('2026-01-01'),
		updatedAt: new Date('2026-01-01'),
		deletedAt: null
	}

	beforeEach(() => {
		resetTestSingletons()
		vi.clearAllMocks()
	})

	afterEach(() => {
		resetTestSingletons()
	})

	it('has the module.list permission', () => {
		expect(ModuleListUseCase.permission).toBe('module.list')
	})

	it('exposes explicit permission and validation schema', async () => {
		const result = await ModuleListUseCase.getPermissionValidationData(
			{
				getUser: () => ({
					membership: {
						permissions: { 'module.list': { key: 'module.list' } }
					}
				})
			} as unknown as ModuleListJobInterface,
			{} as unknown as DependencyContainer
		)

		expect(result).toEqual({
			schema: {
				permission: { type: 'enum', values: ['module.list'] }
			},
			data: { permission: 'module.list' }
		})
	})

	it('returns paginated modules with normalized pagination', async () => {
		const paginated = {
			items: [mockModule],
			pagination: {
				currentPage: 1,
				totalPages: 1,
				totalItems: 1,
				itemsPerPage: 20,
				hasNextPage: false,
				hasPreviousPage: false
			}
		}
		moduleRepo.findMany.mockResolvedValue(paginated)

		const result = await new ModuleListUseCase(makeContainer()).run(
			makeJob({ page: 2, limit: 5, active: true, key: 'user' })
		)

		expect(moduleRepo.findMany).toHaveBeenCalledWith(
			{ active: true, key: 'user' },
			{ page: 2, limit: 5, sortBy: 'createdAt', sortOrder: 'asc', skip: 5 }
		)
		expect(result.data).toEqual(paginated)
		expect(result.metadata?.attempts).toBe(1)
	})

	it('applies default pagination when no params are given', async () => {
		moduleRepo.findMany.mockResolvedValue({ items: [], pagination: {} })

		await new ModuleListUseCase(makeContainer()).run(makeJob())

		expect(moduleRepo.findMany).toHaveBeenCalledWith(
			{ active: undefined, key: undefined },
			{ page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'asc', skip: 0 }
		)
	})
})
