import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { PermissionListJobInterface } from './PermissionListJobInterface'
import { PermissionListUseCase } from './PermissionListUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('PermissionListUseCase', () => {
	const permissionRepo = { findMany: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				permission: permissionRepo
			})
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown> = {}
	): PermissionListJobInterface =>
		({
			getData: () => data,
			getAttempts: () => 1,
			logger
		}) as unknown as PermissionListJobInterface

	const paginatedResult = {
		items: [],
		pagination: {
			currentPage: 1,
			totalPages: 1,
			totalItems: 0,
			itemsPerPage: 20,
			hasNextPage: false,
			hasPreviousPage: false
		}
	}

	beforeEach(() => {
		resetTestSingletons()
		vi.clearAllMocks()
	})

	afterEach(() => {
		resetTestSingletons()
	})

	it('has the permission.list permission', () => {
		expect(PermissionListUseCase.permission).toBe('permission.list')
	})

	it('returns a paginated list with normalized pagination', async () => {
		permissionRepo.findMany.mockResolvedValue(paginatedResult)

		const result = await new PermissionListUseCase(makeContainer()).run(
			makeJob({ page: 2, limit: 10, sortBy: 'key', sortOrder: 'desc' })
		)

		expect(permissionRepo.findMany).toHaveBeenCalledWith(
			{ active: undefined, key: undefined, moduleId: undefined },
			{ page: 2, limit: 10, sortBy: 'key', sortOrder: 'desc', skip: 10 }
		)
		expect(result.data).toEqual(paginatedResult)
	})

	it('passes optional filters to the repository', async () => {
		permissionRepo.findMany.mockResolvedValue(paginatedResult)

		await new PermissionListUseCase(makeContainer()).run(
			makeJob({ active: false, key: 'user', moduleId: 'module-1' })
		)

		expect(permissionRepo.findMany).toHaveBeenCalledWith(
			{ active: false, key: 'user', moduleId: 'module-1' },
			expect.any(Object)
		)
	})
})
