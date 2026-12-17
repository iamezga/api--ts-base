import { vi } from 'vitest'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { OrganizationMineUseCase } from './OrganizationMineUseCase'
import { OrganizationMineJobInterface } from './OrganizationMineJobInterface'

describe('OrganizationMineUseCase', () => {
	const membershipRepository = {
		findAllByUser: vi.fn()
	}
	const organizationRepository = {
		findById: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				membership: membershipRepository,
				organization: organizationRepository
			}),
			logger
		}) as unknown as DependencyContainer

	const makeOrg = (id: string, name: string) => ({
		id,
		name,
		slug: name.toLowerCase(),
		email: null,
		phone: null,
		address: null,
		timezone: 'UTC',
		config: {},
		createdAt: new Date('2026-01-01'),
		updatedAt: new Date('2026-01-01'),
		deletedAt: null
	})

	const makeMembership = (
		id: string,
		organizationId: string,
		overrides: Record<string, unknown> = {}
	) => ({
		id,
		organization: {
			id: organizationId,
			name: organizationId,
			timezone: 'UTC'
		},
		role: {
			id: 'role-1',
			name: 'member',
			label: 'Member'
		},
		status: 'active',
		isOwner: false,
		config: {},
		invitedAt: null,
		joinedAt: new Date('2026-01-01'),
		createdAt: new Date('2026-01-01'),
		updatedAt: new Date('2026-01-01'),
		deletedAt: null,
		...overrides
	})

	const makeJob = (activeMembershipId?: string): OrganizationMineJobInterface =>
		({
			getData: () => ({}),
			getUser: () => ({
				id: 'user-1',
				membership: activeMembershipId ? { id: activeMembershipId } : undefined
			}),
			getAttempts: () => 1,
			logger
		}) as unknown as OrganizationMineJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('returns memberships joined with full organizations, active first', async () => {
		membershipRepository.findAllByUser.mockResolvedValue([
			makeMembership('m-b', 'org-b', { isOwner: true }),
			makeMembership('m-a', 'org-a')
		])
		organizationRepository.findById.mockImplementation((id: string) =>
			Promise.resolve(
				id === 'org-a' ? makeOrg('org-a', 'Alpha') : makeOrg('org-b', 'Beta')
			)
		)

		const useCase = new OrganizationMineUseCase(makeContainer())
		const result = await useCase.run(makeJob('m-a'))

		expect(membershipRepository.findAllByUser).toHaveBeenCalledWith('user-1')
		expect(result.data).toHaveLength(2)
		// Active membership sorts first regardless of name order
		expect(result.data[0]).toMatchObject({
			membershipId: 'm-a',
			isActive: true,
			organization: { id: 'org-a', name: 'Alpha' }
		})
		expect(result.data[1]).toMatchObject({
			membershipId: 'm-b',
			isActive: false,
			isOwner: true,
			organization: expect.objectContaining({ id: 'org-b' })
		})
	})

	it('drops memberships whose organization no longer exists', async () => {
		membershipRepository.findAllByUser.mockResolvedValue([
			makeMembership('m-gone', 'org-deleted'),
			makeMembership('m-ok', 'org-ok')
		])
		organizationRepository.findById.mockImplementation((id: string) =>
			Promise.resolve(id === 'org-ok' ? makeOrg('org-ok', 'Ok') : null)
		)

		const useCase = new OrganizationMineUseCase(makeContainer())
		const result = await useCase.run(makeJob())

		expect(result.data).toHaveLength(1)
		expect(result.data[0].membershipId).toBe('m-ok')
		expect(result.data[0].isActive).toBe(false)
	})

	it('returns an empty list when the user has no memberships', async () => {
		membershipRepository.findAllByUser.mockResolvedValue([])

		const useCase = new OrganizationMineUseCase(makeContainer())
		const result = await useCase.run(makeJob())

		expect(result.data).toEqual([])
		expect(organizationRepository.findById).not.toHaveBeenCalled()
	})

	it('dedupes organization lookups for multiple memberships in the same org', async () => {
		membershipRepository.findAllByUser.mockResolvedValue([
			makeMembership('m-1', 'org-a'),
			makeMembership('m-2', 'org-a')
		])
		organizationRepository.findById.mockResolvedValue(makeOrg('org-a', 'Alpha'))

		const useCase = new OrganizationMineUseCase(makeContainer())
		const result = await useCase.run(makeJob())

		expect(organizationRepository.findById).toHaveBeenCalledTimes(1)
		expect(result.data).toHaveLength(2)
	})
})
