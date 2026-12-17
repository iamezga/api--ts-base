import { BadRequestError, NotFoundError } from '@/errors'
import { resetTestSingletons } from '@/test-utils/resetSingletons'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { vi } from 'vitest'
import { MembershipUpdateUseCase } from './MembershipUpdateUseCase'
import { MembershipUpdateJobInterface } from './MembershipUpdateJobInterface'

describe('MembershipUpdateUseCase', () => {
	const logger = createLoggerMock()
	const membershipRepo = {
		findById: vi.fn(),
		countOwnersByOrganization: vi.fn(),
		update: vi.fn(),
		getPermissions: vi.fn()
	}
	const roleRepo = { findById: vi.fn() }
	const sessionRepo = {
		getUserSessionIds: vi.fn(),
		getSessionMetadata: vi.fn(),
		getSessionContext: vi.fn(),
		updateSessionContext: vi.fn()
	}

	const makeContainer = (): DependencyContainer =>
		({
			logger,
			repositoryManager: createRepositoryManagerMock({
				membership: membershipRepo,
				role: roleRepo,
				session: sessionRepo
			})
		}) as unknown as DependencyContainer

	const makeJob = (data: {
		id: string
		roleId?: string
		status?: string
		config?: Record<string, unknown>
	}) =>
		({
			getData: () => data,
			getUser: () => ({
				id: 'actor-1',
				membership: {
					id: 'member-1',
					organization: {
						id: 'org-1',
						name: 'Org',
						timezone: 'UTC'
					},
					role: {
						id: 'role-admin',
						name: 'admin',
						label: 'Admin'
					}
				}
			}),
			getAttempts: () => 1,
			logger
		}) as unknown as MembershipUpdateJobInterface

	const mockMembership = (overrides: Record<string, unknown> = {}) => {
		membershipRepo.findById.mockResolvedValue({
			id: 'member-2',
			isOwner: false,
			status: 'active',
			userId: 'user-2',
			organization: { id: 'org-1' },
			...overrides
		})
	}

	beforeEach(() => {
		resetTestSingletons()
		vi.clearAllMocks()
		membershipRepo.update.mockResolvedValue({ id: 'member-2' })
	})

	afterEach(() => {
		resetTestSingletons()
	})

	it('rejects when the membership does not exist', async () => {
		membershipRepo.findById.mockResolvedValue(null)

		await expect(
			new MembershipUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'missing' })
			)
		).rejects.toBeInstanceOf(NotFoundError)
	})

	it('protects the only owner from losing the active status', async () => {
		mockMembership({ isOwner: true, status: 'active' })
		membershipRepo.countOwnersByOrganization.mockResolvedValue(1)

		await expect(
			new MembershipUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'member-2', status: 'inactive' })
			)
		).rejects.toBeInstanceOf(BadRequestError)
		expect(membershipRepo.update).not.toHaveBeenCalled()
	})

	it('protects the only owner from being set back to pending', async () => {
		mockMembership({ isOwner: true, status: 'active' })
		membershipRepo.countOwnersByOrganization.mockResolvedValue(1)

		await expect(
			new MembershipUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'member-2', status: 'pending' })
			)
		).rejects.toBeInstanceOf(BadRequestError)
		expect(membershipRepo.update).not.toHaveBeenCalled()
	})

	it('updates an owner status when another owner exists', async () => {
		mockMembership({ isOwner: true, status: 'active' })
		membershipRepo.countOwnersByOrganization.mockResolvedValue(2)
		membershipRepo.update.mockResolvedValue({
			id: 'member-2',
			status: 'inactive'
		})

		const result = await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', status: 'inactive' })
		)

		expect(membershipRepo.update).toHaveBeenCalledWith(
			'member-2',
			{ status: 'inactive' },
			'org-1'
		)
		expect(result.data.status).toBe('inactive')
	})

	it('rejects assigning a missing or inactive role', async () => {
		mockMembership()
		roleRepo.findById.mockResolvedValue(null)

		await expect(
			new MembershipUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'member-2', roleId: 'role-1' })
			)
		).rejects.toBeInstanceOf(BadRequestError)
		expect(membershipRepo.update).not.toHaveBeenCalled()

		roleRepo.findById.mockResolvedValue({
			id: 'role-1',
			active: false,
			organizationId: 'org-1'
		})
		await expect(
			new MembershipUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'member-2', roleId: 'role-1' })
			)
		).rejects.toBeInstanceOf(BadRequestError)
		expect(membershipRepo.update).not.toHaveBeenCalled()
	})

	it('rejects assigning a role from another organization', async () => {
		mockMembership()
		roleRepo.findById.mockResolvedValue({
			id: 'role-foreign',
			active: true,
			organizationId: 'org-2'
		})

		await expect(
			new MembershipUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'member-2', roleId: 'role-foreign' })
			)
		).rejects.toBeInstanceOf(BadRequestError)
		expect(membershipRepo.update).not.toHaveBeenCalled()
	})

	it('accepts a role belonging to the organization', async () => {
		mockMembership()
		roleRepo.findById.mockResolvedValue({
			id: 'role-viewer',
			active: true,
			organizationId: 'org-1'
		})
		membershipRepo.update.mockResolvedValue({
			id: 'member-2',
			role: { id: 'role-viewer' }
		})
		sessionRepo.getUserSessionIds.mockResolvedValue([])

		const result = await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', roleId: 'role-viewer' })
		)

		expect(membershipRepo.update).toHaveBeenCalledWith(
			'member-2',
			{ roleId: 'role-viewer' },
			'org-1'
		)
		expect(result.data).toBeDefined()
	})

	it('allows keeping the owner active without counting owners', async () => {
		mockMembership({ isOwner: true, status: 'active' })
		membershipRepo.update.mockResolvedValue({ id: 'member-2' })

		await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', status: 'active', config: { note: 'x' } })
		)

		expect(membershipRepo.countOwnersByOrganization).not.toHaveBeenCalled()
		expect(membershipRepo.update).toHaveBeenCalledWith(
			'member-2',
			{ status: 'active', config: { note: 'x' } },
			'org-1'
		)
	})

	it('refreshes the membership context in active Redis sessions on role change', async () => {
		mockMembership()
		roleRepo.findById.mockResolvedValue({
			id: 'role-viewer',
			active: true,
			organizationId: 'org-1'
		})
		membershipRepo.update.mockResolvedValue({
			id: 'member-2',
			role: {
				id: 'role-viewer',
				name: 'viewer',
				label: 'Viewer'
			}
		})
		membershipRepo.getPermissions.mockResolvedValue({
			'membership.update': {
				id: 'permission-1',
				key: 'membership.update',
				active: true
			}
		})
		sessionRepo.getUserSessionIds.mockResolvedValue(['session-1'])
		sessionRepo.getSessionMetadata.mockResolvedValue({ maxSessionTime: 3600 })
		sessionRepo.updateSessionContext.mockResolvedValue(true)
		sessionRepo.getSessionContext.mockResolvedValue({
			user: { id: 'user-2' },
			memberships: [],
			activeMembership: {
				id: 'member-2',
				role: {
					id: 'role-admin',
					name: 'admin',
					label: 'Admin'
				},
				permissions: { 'membership.update': {} }
			}
		})

		await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', roleId: 'role-viewer' })
		)

		expect(membershipRepo.getPermissions).toHaveBeenCalledWith('member-2')
		expect(sessionRepo.updateSessionContext).toHaveBeenCalledWith(
			'session-1',
			expect.objectContaining({
				activeMembership: expect.objectContaining({
					id: 'member-2',
					role: expect.objectContaining({ id: 'role-viewer' }),
					permissions: expect.objectContaining({
						'membership.update': expect.objectContaining({
							id: 'permission-1'
						})
					})
				})
			}),
			3600
		)
	})

	it('skips sessions without metadata, context or matching membership', async () => {
		mockMembership()
		roleRepo.findById.mockResolvedValue({
			id: 'role-viewer',
			active: true,
			organizationId: 'org-1'
		})
		membershipRepo.getPermissions.mockResolvedValue({})
		sessionRepo.getUserSessionIds.mockResolvedValue([
			'session-no-meta',
			'session-no-context',
			'session-no-active-membership',
			'session-other-membership',
			'session-1'
		])
		sessionRepo.getSessionMetadata.mockImplementation((sessionId: string) =>
			Promise.resolve(
				sessionId === 'session-no-meta' ? null : { maxSessionTime: 3600 }
			)
		)
		sessionRepo.getSessionContext.mockImplementation((sessionId: string) =>
			Promise.resolve(
				sessionId === 'session-no-context'
					? null
					: sessionId === 'session-no-active-membership'
						? {
								user: { id: 'user-2' },
								memberships: [],
								activeMembership: null
							}
						: {
								user: { id: 'user-2' },
								memberships: [],
								activeMembership: {
									id:
										sessionId === 'session-other-membership'
											? 'member-other'
											: 'member-2',
									permissions: {}
								}
							}
			)
		)

		await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', roleId: 'role-viewer' })
		)

		expect(sessionRepo.updateSessionContext).toHaveBeenCalledTimes(1)
		expect(sessionRepo.updateSessionContext).toHaveBeenCalledWith(
			'session-1',
			expect.anything(),
			3600
		)
	})

	it('warns when a session context refresh fails', async () => {
		mockMembership()
		roleRepo.findById.mockResolvedValue({
			id: 'role-viewer',
			active: true,
			organizationId: 'org-1'
		})
		membershipRepo.getPermissions.mockResolvedValue({})
		sessionRepo.getUserSessionIds.mockResolvedValue(['session-1'])
		sessionRepo.getSessionMetadata.mockResolvedValue({ maxSessionTime: 3600 })
		sessionRepo.getSessionContext.mockResolvedValue({
			user: { id: 'user-2' },
			memberships: [],
			activeMembership: { id: 'member-2', permissions: {} }
		})
		sessionRepo.updateSessionContext.mockResolvedValue(false)

		await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', roleId: 'role-viewer' })
		)

		expect(logger.warn).toHaveBeenCalledWith(
			{ sessionId: 'session-1', membershipId: 'member-2' },
			'Could not refresh Redis context after membership update'
		)
	})

	it('skips session refresh when the membership is deactivated', async () => {
		mockMembership()
		membershipRepo.countOwnersByOrganization.mockResolvedValue(2)

		await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', status: 'inactive' })
		)

		expect(sessionRepo.getUserSessionIds).not.toHaveBeenCalled()
		expect(sessionRepo.updateSessionContext).not.toHaveBeenCalled()
	})

	it('does not refresh sessions when only status or config change', async () => {
		mockMembership()

		await new MembershipUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'member-2', config: { note: 'x' } })
		)

		expect(sessionRepo.getUserSessionIds).not.toHaveBeenCalled()
		expect(sessionRepo.updateSessionContext).not.toHaveBeenCalled()
	})

	it('exposes the update permission and validation schema', async () => {
		expect(MembershipUpdateUseCase.permission).toBe('membership.update')
		const data = await MembershipUpdateUseCase.getPermissionValidationData(
			makeJob({ id: 'member-2' }),
			makeContainer()
		)
		expect(data.schema).toBeDefined()
	})
})
