import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { OrganizationListJobInterface } from './OrganizationListJobInterface'
import { OrganizationListUseCase } from './OrganizationListUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('OrganizationListUseCase', () => {
	const orgRepo = { findMany: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({ organization: orgRepo })
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown>
	): OrganizationListJobInterface =>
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
					permissions: { 'organization.list': {} }
				}
			}),
			logger
		}) as unknown as OrganizationListJobInterface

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

	it('has the organization.list permission', () => {
		expect(OrganizationListUseCase.permission).toBe('organization.list')
	})

	it('restricts TENANT users to their own organization', async () => {
		orgRepo.findMany.mockResolvedValue(paginatedResult)

		await new OrganizationListUseCase(makeContainer()).run(
			makeJob({ page: 1, limit: 10 })
		)

		expect(orgRepo.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ organizationId: 'org-1' }),
			expect.any(Object)
		)
	})

	it('restricts users to their own organization', async () => {
		orgRepo.findMany.mockResolvedValue(paginatedResult)

		await new OrganizationListUseCase(makeContainer()).run(
			makeJob({ page: 1, limit: 10 })
		)

		expect(orgRepo.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ organizationId: 'org-1' }),
			expect.any(Object)
		)
	})

	it('returns a typed paginated response', async () => {
		orgRepo.findMany.mockResolvedValue(paginatedResult)

		const result = await new OrganizationListUseCase(makeContainer()).run(
			makeJob({})
		)

		expect(result.data).toEqual(paginatedResult)
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'organization.list': true } }
			})
		} as unknown as OrganizationListJobInterface

		const result = await OrganizationListUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'organization.list' })
	})
})
