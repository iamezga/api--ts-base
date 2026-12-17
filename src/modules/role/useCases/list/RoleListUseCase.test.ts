import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { RoleListJobInterface } from './RoleListJobInterface'
import { RoleListUseCase } from './RoleListUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('RoleListUseCase', () => {
	const roleRepo = { findMany: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({ role: roleRepo })
		}) as unknown as DependencyContainer

	const makeJob = (data: Record<string, unknown> = {}): RoleListJobInterface =>
		({
			getData: () => data,
			getAttempts: () => 1,
			getUser: () => ({
				id: 'user-1',
				membership: {
					id: 'membership-1',
					organization: {
						id: 'org-1',
						name: 'Org',
						timezone: 'UTC'
					},
					role: {
						id: 'role-1',
						name: 'admin',
						label: 'Admin'
					},
					permissions: { 'role.list': {} }
				}
			}),
			logger
		}) as unknown as RoleListJobInterface

	const paginatedResult = {
		items: [],
		pagination: {
			currentPage: 1,
			totalPages: 1,
			totalItems: 0,
			itemsPerPage: 10,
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

	it('has the role.list permission', () => {
		expect(RoleListUseCase.permission).toBe('role.list')
	})

	it('returns a paginated list scoped to the organization', async () => {
		roleRepo.findMany.mockResolvedValue(paginatedResult)

		const result = await new RoleListUseCase(makeContainer()).run(
			makeJob({ page: 1, limit: 10 })
		)

		expect(roleRepo.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ organizationId: 'org-1' }),
			expect.any(Object)
		)
		expect(result.data).toEqual(paginatedResult)
	})

	it('passes optional filters to the repository', async () => {
		roleRepo.findMany.mockResolvedValue(paginatedResult)

		await new RoleListUseCase(makeContainer()).run(makeJob({ name: 'admin' }))

		expect(roleRepo.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ name: 'admin' }),
			expect.any(Object)
		)
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'role.list': true } }
			})
		} as unknown as RoleListJobInterface

		const result = await RoleListUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'role.list' })
	})
})
