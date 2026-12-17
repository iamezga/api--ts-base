import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { MembershipListJobInterface } from './MembershipListJobInterface'
import { MembershipListUseCase } from './MembershipListUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('MembershipListUseCase', () => {
	const membershipRepo = { findMany: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				membership: membershipRepo
			})
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown> = {}
	): MembershipListJobInterface =>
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
					permissions: { 'membership.list': {} }
				}
			}),
			logger
		}) as unknown as MembershipListJobInterface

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

	it('has the membership.list permission', () => {
		expect(MembershipListUseCase.permission).toBe('membership.list')
	})

	it('exposes explicit permission and validation schema', async () => {
		const result = await MembershipListUseCase.getPermissionValidationData(
			{
				getUser: () => ({
					membership: {
						permissions: { 'membership.list': { key: 'membership.list' } }
					}
				})
			} as unknown as MembershipListJobInterface,
			{} as unknown as DependencyContainer
		)

		expect(result).toEqual({
			schema: {
				permission: { type: 'enum', values: ['membership.list'] }
			},
			data: { permission: 'membership.list' }
		})
	})

	it('returns a paginated list scoped to the organization', async () => {
		membershipRepo.findMany.mockResolvedValue(paginatedResult)

		const result = await new MembershipListUseCase(makeContainer()).run(
			makeJob({ page: 1 })
		)

		expect(membershipRepo.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ organizationId: 'org-1' }),
			expect.any(Object)
		)
		expect(result.data).toEqual(paginatedResult)
	})

	it('passes optional filters to the repository', async () => {
		membershipRepo.findMany.mockResolvedValue(paginatedResult)

		await new MembershipListUseCase(makeContainer()).run(
			makeJob({ status: 'active', userId: 'u-1' })
		)

		expect(membershipRepo.findMany).toHaveBeenCalledWith(
			expect.objectContaining({ status: 'active', userId: 'u-1' }),
			expect.any(Object)
		)
	})
})
