import { vi } from 'vitest'
import { ForbiddenError, UnauthorizedError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { MembershipSelectJobInterface } from './MembershipSelectJobInterface'
import { MembershipSelectUseCase } from './MembershipSelectUseCase'
import { createRepositoryManagerMock } from '@/test-utils/mocks'

describe('MembershipSelectUseCase', () => {
	const membershipRepository = {
		findByIdAnyStatus: vi.fn(),
		getPermissions: vi.fn()
	}

	const sessionRepository = {
		getSessionMetadata: vi.fn(),
		getSessionContext: vi.fn(),
		updateSessionContext: vi.fn(),
		deleteSession: vi.fn()
	}

	const auditService = {
		record: vi.fn()
	}

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				membership: membershipRepository,
				session: sessionRepository
			}),
			services: {
				auditService
			}
		}) as unknown as DependencyContainer

	const makeJob = (overrides: Partial<MembershipSelectJobInterface> = {}) =>
		({
			getData: () => ({ id: 'membership-1' }),
			getMeta: () => ({ sessionId: 'session-1' }),
			getUser: () => ({
				id: 'user-1',
				memberships: [{ id: 'membership-1' }]
			}),
			setUser: vi.fn(),
			...overrides
		}) as unknown as MembershipSelectJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
		auditService.record.mockResolvedValue(undefined)
	})

	it('should expose explicit permission and validation schema', async () => {
		expect(MembershipSelectUseCase.permission).toBe('membership.select')

		const result = await MembershipSelectUseCase.getPermissionValidationData(
			{
				getUser: () => ({
					membership: {
						permissions: {
							'membership.select': { key: 'membership.select' }
						}
					}
				})
			} as unknown as MembershipSelectJobInterface,
			{} as unknown as DependencyContainer
		)

		expect(result).toEqual({
			schema: {
				permission: {
					type: 'enum',
					values: ['membership.select']
				}
			},
			data: {
				permission: 'membership.select'
			}
		})
	})

	it('should throw unauthorized when sessionId is missing', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		const job = makeJob({
			getMeta: () => ({
				timestamp: Date.now(),
				method: 'POST',
				url: '/v1/membership/select'
			})
		} as unknown as Partial<MembershipSelectJobInterface>)

		await expect(useCase.run(job)).rejects.toBeInstanceOf(UnauthorizedError)
		expect(auditService.record).not.toHaveBeenCalled()
	})

	it('should audit and throw forbidden when membership is not owned by user', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		const job = makeJob({
			getData: () => ({ id: 'membership-2' }),
			getUser: (() => ({
				id: 'user-1',
				memberships: [{ id: 'membership-1' }]
			})) as MembershipSelectJobInterface['getUser']
		} as unknown as Partial<MembershipSelectJobInterface>)

		await expect(useCase.run(job)).rejects.toBeInstanceOf(ForbiddenError)
		expect(auditService.record).toHaveBeenCalledWith(
			'security.forbidden_access',
			job,
			'membership',
			'membership-2',
			expect.objectContaining({
				reason: 'membership_not_owned',
				sessionId: 'session-1',
				membershipId: 'membership-2'
			}),
			undefined,
			expect.objectContaining({
				category: 'security',
				severity: 'warning',
				result: expect.objectContaining({ status: 'denied' })
			})
		)
	})

	it('should select membership and emit membership.selected audit event', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		const setUser = vi.fn()
		const job = makeJob({ setUser } as Partial<MembershipSelectJobInterface>)

		const membership = {
			id: 'membership-1',
			status: 'active',
			organization: { id: 'org-1', name: 'Org' },
			role: { id: 'role-1', name: 'Admin' }
		}

		membershipRepository.findByIdAnyStatus.mockResolvedValue(membership)
		membershipRepository.getPermissions.mockResolvedValue({
			'user.read': true,
			'user.update': true
		})
		sessionRepository.getSessionMetadata.mockResolvedValue({
			maxSessionTime: 3600
		})
		sessionRepository.getSessionContext.mockResolvedValue({
			memberships: [membership],
			activeMembership: null
		})
		sessionRepository.updateSessionContext.mockResolvedValue(true)

		const result = await useCase.run(job)

		expect(result.data.activeMembership.id).toBe('membership-1')
		expect(sessionRepository.updateSessionContext).toHaveBeenCalled()
		expect(setUser).toHaveBeenCalled()
		expect(auditService.record).toHaveBeenCalledWith(
			'membership.selected',
			job,
			'membership',
			'membership-1',
			expect.objectContaining({
				sessionId: 'session-1',
				organizationId: 'org-1',
				roleId: 'role-1'
			}),
			undefined,
			expect.objectContaining({
				category: 'operational',
				severity: 'info',
				result: { status: 'success' }
			})
		)
	})

	it('should throw NotFoundError when membership does not exist', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		membershipRepository.findByIdAnyStatus.mockResolvedValue(null)

		await expect(useCase.run(makeJob())).rejects.toThrow('Membership not found')
	})

	it('should throw ForbiddenError when membership is suspended by plan', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		membershipRepository.findByIdAnyStatus.mockResolvedValue({
			id: 'membership-1',
			status: 'suspended',
			organization: { id: 'org-1' },
			role: { id: 'role-1' }
		})

		await expect(useCase.run(makeJob())).rejects.toBeInstanceOf(ForbiddenError)
		expect(membershipRepository.getPermissions).not.toHaveBeenCalled()
	})

	it('should throw NotFoundError for non-active non-suspended memberships', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		membershipRepository.findByIdAnyStatus.mockResolvedValue({
			id: 'membership-1',
			status: 'pending',
			organization: { id: 'org-1' },
			role: { id: 'role-1' }
		})

		await expect(useCase.run(makeJob())).rejects.toThrow('Membership not found')
		expect(membershipRepository.getPermissions).not.toHaveBeenCalled()
	})

	it('should throw unauthorized when session metadata is missing', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		membershipRepository.findByIdAnyStatus.mockResolvedValue({
			id: 'membership-1',
			status: 'active',
			organization: { id: 'org-1' },
			role: { id: 'role-1' }
		})
		membershipRepository.getPermissions.mockResolvedValue({})
		sessionRepository.getSessionMetadata.mockResolvedValue(null)

		await expect(useCase.run(makeJob())).rejects.toBeInstanceOf(
			UnauthorizedError
		)
	})

	it('should throw forbidden when user memberships is not an array', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		const job = makeJob({
			getUser: (() => ({
				id: 'user-1',
				memberships: undefined
			})) as unknown as MembershipSelectJobInterface['getUser']
		} as unknown as Partial<MembershipSelectJobInterface>)

		await expect(useCase.run(job)).rejects.toBeInstanceOf(ForbiddenError)
	})

	it('should delete session and throw unauthorized when session context is missing', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		membershipRepository.findByIdAnyStatus.mockResolvedValue({
			id: 'membership-1',
			status: 'active',
			organization: { id: 'org-1' },
			role: { id: 'role-1' }
		})
		membershipRepository.getPermissions.mockResolvedValue({})
		sessionRepository.getSessionMetadata.mockResolvedValue({
			maxSessionTime: 3600
		})
		sessionRepository.getSessionContext.mockResolvedValue(null)
		sessionRepository.deleteSession.mockResolvedValue(true)

		await expect(useCase.run(makeJob())).rejects.toBeInstanceOf(
			UnauthorizedError
		)
		expect(sessionRepository.deleteSession).toHaveBeenCalledWith('session-1')
	})

	it('should throw AppError when session context update fails', async () => {
		const useCase = new MembershipSelectUseCase(makeContainer())
		membershipRepository.findByIdAnyStatus.mockResolvedValue({
			id: 'membership-1',
			status: 'active',
			organization: { id: 'org-1' },
			role: { id: 'role-1' }
		})
		membershipRepository.getPermissions.mockResolvedValue({})
		sessionRepository.getSessionMetadata.mockResolvedValue({
			maxSessionTime: 3600
		})
		sessionRepository.getSessionContext.mockResolvedValue({
			memberships: [],
			activeMembership: null
		})
		sessionRepository.updateSessionContext.mockResolvedValue(false)

		await expect(useCase.run(makeJob())).rejects.toThrow(
			'Could not update session context in Redis.'
		)
	})
})
