import { vi } from 'vitest'

import { Membership } from '@/modules/membership/entities/Membership'
import { SessionContext } from '@/modules/session/entities/Session'
import { JobInterface } from '@/types/job/JobInterface'
import { createContainerMock, createLoggerMock } from '@/test-utils/mocks'
import { syncSessionMemberships } from './sessionMemberships'

const makeMembership = (overrides?: Partial<Membership>): Membership =>
	({
		id: 'membership-1',
		userId: 'user-1',
		organization: { id: 'org-1', name: 'Org' },
		role: { id: 'role-1', name: 'admin', label: 'Admin' },
		status: 'active',
		isOwner: true,
		config: {},
		permissions: {},
		modules: [],
		invitedAt: null,
		joinedAt: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		deletedAt: null,
		...overrides
	}) as Membership

const makeSessionContext = (
	overrides?: Partial<SessionContext>
): SessionContext => ({
	user: {
		id: 'user-1',
		email: 'user@example.com',
		name: 'User',
		surname: null,
		config: {},
		lastLogin: null
	},
	memberships: [],
	activeMembership: null,
	...overrides
})

describe('syncSessionMemberships', () => {
	const sessionRepo = {
		getSessionMetadata: vi.fn(),
		getSessionContext: vi.fn(),
		updateSessionContext: vi.fn()
	}
	const membershipRepo = {
		findAllByUser: vi.fn(),
		getPermissions: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = () =>
		createContainerMock({
			logger,
			repositoryManager: {
				get: vi.fn((name: string) => {
					if (name === 'session') return sessionRepo
					if (name === 'membership') return membershipRepo
					throw new Error(`Repository '${name}' not mocked`)
				}),
				getAll: vi.fn(() => ({}))
			} as never
		})

	const makeJob = (sessionId?: string): JobInterface =>
		({
			getMeta: () => ({ sessionId }),
			getUser: () => ({ id: 'user-1' })
		}) as unknown as JobInterface

	beforeEach(() => {
		vi.clearAllMocks()
		sessionRepo.getSessionMetadata.mockResolvedValue({ maxSessionTime: 3600 })
		sessionRepo.getSessionContext.mockResolvedValue(makeSessionContext())
		sessionRepo.updateSessionContext.mockResolvedValue(true)
		membershipRepo.findAllByUser.mockResolvedValue([])
		membershipRepo.getPermissions.mockResolvedValue({})
	})

	it('should no-op when the job has no sessionId', async () => {
		await syncSessionMemberships(makeContainer(), makeJob())

		expect(sessionRepo.getSessionMetadata).not.toHaveBeenCalled()
		expect(membershipRepo.findAllByUser).not.toHaveBeenCalled()
	})

	it('should no-op when the session metadata is missing', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue(null)

		await syncSessionMemberships(makeContainer(), makeJob('session-1'))

		expect(membershipRepo.findAllByUser).not.toHaveBeenCalled()
		expect(sessionRepo.updateSessionContext).not.toHaveBeenCalled()
	})

	it('should no-op when the session context is missing', async () => {
		sessionRepo.getSessionContext.mockResolvedValue(null)

		await syncSessionMemberships(makeContainer(), makeJob('session-1'))

		expect(membershipRepo.findAllByUser).not.toHaveBeenCalled()
		expect(sessionRepo.updateSessionContext).not.toHaveBeenCalled()
	})

	it('should clear the active membership when the user has none', async () => {
		membershipRepo.findAllByUser.mockResolvedValue([])
		sessionRepo.getSessionContext.mockResolvedValue(
			makeSessionContext({
				activeMembership: {
					id: 'old-membership',
					organization: {
						id: 'org-1',
						name: 'Org',
						timezone: 'UTC'
					},
					role: { id: 'r', name: 'r', label: 'R' },
					permissions: {},
					selectedAt: 123
				}
			})
		)

		await syncSessionMemberships(makeContainer(), makeJob('session-1'))

		expect(sessionRepo.updateSessionContext).toHaveBeenCalledWith(
			'session-1',
			expect.objectContaining({ memberships: [], activeMembership: null }),
			3600
		)
		expect(membershipRepo.getPermissions).not.toHaveBeenCalled()
	})

	it('should keep the current active membership and its selectedAt', async () => {
		const active = makeMembership({ id: 'membership-active' })
		membershipRepo.findAllByUser.mockResolvedValue([active])
		membershipRepo.getPermissions.mockResolvedValue({ 'org.list': {} })
		sessionRepo.getSessionContext.mockResolvedValue(
			makeSessionContext({
				activeMembership: {
					id: 'membership-active',
					organization: {
						id: 'org-1',
						name: 'Org',
						timezone: 'UTC'
					},
					role: { id: 'r', name: 'r', label: 'R' },
					permissions: {},
					selectedAt: 42
				}
			})
		)

		await syncSessionMemberships(makeContainer(), makeJob('session-1'))

		expect(sessionRepo.updateSessionContext).toHaveBeenCalledWith(
			'session-1',
			expect.objectContaining({
				memberships: [active],
				activeMembership: expect.objectContaining({
					id: 'membership-active',
					permissions: { 'org.list': {} },
					selectedAt: 42
				})
			}),
			3600
		)
	})

	it('should pick the first active membership with owned first when the current one is gone', async () => {
		const invited = makeMembership({
			id: 'membership-invited',
			isOwner: false
		})
		const owned = makeMembership({ id: 'membership-owned', isOwner: true })
		const inactive = makeMembership({
			id: 'membership-inactive',
			status: 'invited'
		})
		membershipRepo.findAllByUser.mockResolvedValue([invited, inactive, owned])
		sessionRepo.getSessionContext.mockResolvedValue(
			makeSessionContext({
				activeMembership: {
					id: 'membership-deleted',
					organization: {
						id: 'org-x',
						name: 'OrgX',
						timezone: 'UTC'
					},
					role: { id: 'r', name: 'r', label: 'R' },
					permissions: {},
					selectedAt: 7
				}
			})
		)

		await syncSessionMemberships(makeContainer(), makeJob('session-1'))

		expect(sessionRepo.updateSessionContext).toHaveBeenCalledWith(
			'session-1',
			expect.objectContaining({
				activeMembership: expect.objectContaining({
					id: 'membership-owned'
				})
			}),
			3600
		)
	})

	it('should warn when the session context cannot be refreshed', async () => {
		membershipRepo.findAllByUser.mockResolvedValue([makeMembership()])
		sessionRepo.updateSessionContext.mockResolvedValue(false)

		await syncSessionMemberships(makeContainer(), makeJob('session-1'))

		expect(logger.warn).toHaveBeenCalledWith(
			{ sessionId: 'session-1' },
			'Could not refresh session context after membership change'
		)
	})

	it('should swallow repository errors and warn', async () => {
		membershipRepo.findAllByUser.mockRejectedValue(new Error('db down'))

		await syncSessionMemberships(makeContainer(), makeJob('session-1'))

		expect(logger.warn).toHaveBeenCalledWith(
			{ err: expect.any(Error) },
			'Session membership sync failed; continuing without refresh'
		)
		expect(sessionRepo.updateSessionContext).not.toHaveBeenCalled()
	})
})
