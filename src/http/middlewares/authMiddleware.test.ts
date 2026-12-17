import { NextFunction, Request, Response } from 'express'
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken'
import { vi } from 'vitest'
import { getContainer } from '../../core/dependencyContainer'
import { UnauthorizedError } from '../../errors'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '../../test-utils/mocks'
import { RequestData } from '../../types/RequestData'
import { JobInterface } from '../../types/job/JobInterface'
import { authMiddleware } from './authMiddleware'

vi.mock('@/core/dependencyContainer', () => ({
	getContainer: vi.fn()
}))

describe('authMiddleware', () => {
	let req: Partial<Request>
	let res: Partial<Response>
	let next: ReturnType<typeof vi.fn>
	let jobMock: JobInterface
	let sessionRepo: {
		getSessionMetadata: ReturnType<typeof vi.fn>
		getSessionContext: ReturnType<typeof vi.fn>
		deleteSession: ReturnType<typeof vi.fn>
		deleteAllUserSessions: ReturnType<typeof vi.fn>
		updateLastActivity: ReturnType<typeof vi.fn>
		getUserSessionIds: ReturnType<typeof vi.fn>
	}
	let userRepo: {
		findStatusById: ReturnType<typeof vi.fn>
	}
	let membershipRepo: {
		isActiveById: ReturnType<typeof vi.fn>
	}
	let container: {
		config: { get: ReturnType<typeof vi.fn> }
		libs: { jwt: { verify: ReturnType<typeof vi.fn> } }
		repositoryManager: unknown
	}

	beforeEach(() => {
		req = {
			headers: {},
			requestData: {
				id: 'req-1',
				token: 'valid.token',
				attempts: 1,
				meta: { timestamp: Date.now(), method: 'GET', url: '/v1/test' }
			} as RequestData
		}
		jobMock = {
			logger: createLoggerMock(),
			getId: vi.fn().mockReturnValue('job-1'),
			getMeta: vi.fn().mockReturnValue({
				timestamp: Date.now(),
				method: 'GET',
				url: '/v1/test'
			}),
			getData: vi.fn().mockReturnValue({}),
			getUser: vi.fn(),
			getPublicUser: vi.fn(),
			getAttempts: vi.fn().mockReturnValue(1),
			getProgress: vi.fn().mockReturnValue(0),
			getRecaptchaResponse: vi.fn().mockReturnValue(undefined),
			setMeta: vi.fn(),
			updateMeta: vi.fn(),
			setData: vi.fn(),
			setUser: vi.fn(),
			setAttempts: vi.fn(),
			setRecaptchaResponse: vi.fn(),
			markFailed: vi.fn(),
			markCompleted: vi.fn(),
			markInProgress: vi.fn(),
			updateProgress: vi.fn()
		}
		res = { locals: { job: jobMock } }
		next = vi.fn()

		sessionRepo = {
			getSessionMetadata: vi.fn(),
			getSessionContext: vi.fn(),
			deleteSession: vi.fn(),
			deleteAllUserSessions: vi.fn(),
			updateLastActivity: vi.fn(),
			getUserSessionIds: vi.fn()
		}

		userRepo = {
			findStatusById: vi.fn()
		}

		membershipRepo = {
			isActiveById: vi.fn().mockResolvedValue(true)
		}

		container = {
			config: { get: vi.fn().mockReturnValue('secret') },
			libs: {
				jwt: { verify: vi.fn(() => ({ userId: 'u1', sessionId: 's1' })) }
			},
			repositoryManager: createRepositoryManagerMock({
				session: sessionRepo,
				user: userRepo,
				membership: membershipRepo
			})
		}
		;(getContainer as ReturnType<typeof vi.fn>).mockReturnValue(container)
	})

	it('should call next with error when requestData or job is missing', async () => {
		;(req as Request).requestData = undefined as unknown as RequestData
		res.locals = {} as unknown as Response['locals']

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(next).toHaveBeenCalledWith(
			expect.objectContaining({
				message: expect.stringMatching(/must run before/)
			})
		)
	})

	it('should call next with UnauthorizedError when token is missing', async () => {
		req.requestData = {
			id: 'req-2',
			token: undefined,
			attempts: 1,
			meta: { timestamp: Date.now(), method: 'GET', url: '/v1/test' }
		}
		req.headers = {}

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should call next with UnauthorizedError when sessionMetadata is missing', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue(null)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should extract token from Authorization header when requestData.token is missing', async () => {
		req.requestData = {
			id: 'req-3',
			token: 'header.token',
			attempts: 1,
			meta: { timestamp: Date.now(), method: 'GET', url: '/v1/test' }
		}
		req.headers = {}

		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60 * 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60 * 60
		})
		sessionRepo.getSessionContext.mockResolvedValue({
			user: {
				id: 'u1',
				email: 'user@example.com',
				name: 'FromHeader',
				surname: 'Test',
				status: 'active',
				config: {}
			},
			memberships: [],
			activeMembership: null
		})
		userRepo.findStatusById.mockResolvedValue({
			name: 'DbName',
			surname: 'DbSurname',
			email: 'db@example.com',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		})
		sessionRepo.updateLastActivity.mockResolvedValue(true)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(container.libs.jwt.verify).toHaveBeenCalledWith(
			'header.token',
			'secret'
		)
		expect(jobMock.setUser).toHaveBeenCalledWith(
			expect.objectContaining({ id: 'u1', name: 'DbName' })
		)
		expect(next).toHaveBeenCalledWith()
	})

	it('should call next with UnauthorizedError and delete session when session is expired or inactive', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now() - 9999999,
			maxInactiveTime: 1,
			sessionStartTime: Date.now() - 9999999,
			maxSessionTime: 1
		})

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(sessionRepo.deleteSession).toHaveBeenCalledWith('s1')
		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should call next with UnauthorizedError and delete all sessions when user data is missing', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60
		})
		sessionRepo.getSessionContext.mockResolvedValue(null)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(sessionRepo.deleteSession).toHaveBeenCalledWith('s1')
		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should call next with UnauthorizedError and delete all sessions when user status is invalid', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60
		})
		sessionRepo.getSessionContext.mockResolvedValue({
			user: {
				id: 'u1',
				email: 'user@example.com',
				name: 'Name',
				surname: 'Test',
				status: 'active',
				config: {}
			},
			memberships: [],
			activeMembership: null
		})
		userRepo.findStatusById.mockResolvedValue(null)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(sessionRepo.deleteAllUserSessions).toHaveBeenCalledWith('u1')
		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should set user in job, refresh last activity, and call next when authentication succeeds', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60 * 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60 * 60
		})
		sessionRepo.getSessionContext.mockResolvedValue({
			user: {
				id: 'u1',
				email: 'user@example.com',
				name: 'Name',
				surname: 'Test',
				status: 'active',
				config: {}
			},
			memberships: [],
			activeMembership: null
		})
		userRepo.findStatusById.mockResolvedValue({
			name: 'DbName',
			surname: 'DbSurname',
			email: 'db@example.com',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		})
		sessionRepo.updateLastActivity.mockResolvedValue(true)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(jobMock.setUser).toHaveBeenCalledWith(
			expect.objectContaining({
				id: 'u1',
				name: 'DbName',
				surname: 'DbSurname',
				email: 'db@example.com',
				status: 'active'
			})
		)
		expect(sessionRepo.updateLastActivity).toHaveBeenCalledWith('s1', 60 * 60)
		expect(next).toHaveBeenCalledWith()
	})

	it('should set the authenticated user with the active membership', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60 * 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60 * 60
		})
		sessionRepo.getSessionContext.mockResolvedValue({
			user: {
				id: 'u1',
				email: 'user@example.com',
				name: 'Name',
				surname: 'Test',
				status: 'active',
				config: {}
			},
			memberships: [],
			activeMembership: {
				id: 'm1',
				organization: {
					id: 'o1',
					name: 'Org',
					timezone: 'UTC'
				},
				role: { id: 'r1', name: 'admin', label: 'Admin' },
				selectedAt: Date.now()
			}
		})
		userRepo.findStatusById.mockResolvedValue({
			name: 'DbName',
			surname: 'DbSurname',
			email: 'db@example.com',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		})
		sessionRepo.updateLastActivity.mockResolvedValue(true)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(jobMock.setUser).toHaveBeenCalledWith(
			expect.objectContaining({
				membership: expect.objectContaining({
					id: 'm1'
				})
			})
		)
		expect(next).toHaveBeenCalledWith()
	})

	it('should delete only sessions bound to an inactive membership', async () => {
		const activeMembershipContext = {
			id: 'm-suspended',
			organization: {
				id: 'o1',
				name: 'Org',
				timezone: 'UTC'
			},
			role: { id: 'r1', name: 'admin', label: 'Admin' },
			status: 'suspended',
			permissions: {},
			selectedAt: Date.now()
		}
		const validSessionContext = {
			user: {
				id: 'u1',
				email: 'user@example.com',
				name: 'Name',
				surname: 'Test',
				status: 'active',
				config: {}
			},
			memberships: [],
			activeMembership: {
				...activeMembershipContext,
				id: 'm-active',
				status: 'active'
			}
		}
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60 * 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60 * 60
		})
		sessionRepo.getSessionContext.mockImplementation((sessionId: string) =>
			Promise.resolve(
				sessionId === 's1'
					? {
							user: validSessionContext.user,
							memberships: [],
							activeMembership: activeMembershipContext
						}
					: validSessionContext
			)
		)
		userRepo.findStatusById.mockResolvedValue({
			name: 'DbName',
			surname: 'DbSurname',
			email: 'db@example.com',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		})
		membershipRepo.isActiveById.mockResolvedValue(false)
		sessionRepo.getUserSessionIds.mockResolvedValue(['s1', 's2'])
		sessionRepo.deleteSession.mockResolvedValue(true)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(membershipRepo.isActiveById).toHaveBeenCalledWith('m-suspended')
		expect(sessionRepo.deleteSession).toHaveBeenCalledTimes(1)
		expect(sessionRepo.deleteSession).toHaveBeenCalledWith('s1')
		expect(sessionRepo.deleteAllUserSessions).not.toHaveBeenCalled()
		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should call next with UnauthorizedError when token is expired', async () => {
		container.libs.jwt.verify.mockImplementation(() => {
			throw new TokenExpiredError('expired', new Date())
		})

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should call next with UnauthorizedError when token is invalid', async () => {
		container.libs.jwt.verify.mockImplementation(() => {
			throw new JsonWebTokenError('invalid')
		})

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})
	it('should filter out deleted memberships from the authenticated user', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60 * 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60 * 60
		})
		sessionRepo.getSessionContext.mockResolvedValue({
			user: {
				id: 'u1',
				email: 'user@example.com',
				name: 'Test',
				surname: 'User',
				status: 'active',
				config: {}
			},
			memberships: [
				{
					id: 'm-deleted',
					organization: { id: 'org-old' },
					role: { id: 'role-1' },
					status: 'active',
					deletedAt: new Date()
				},
				{
					id: 'm-active',
					organization: { id: 'org-1' },
					role: { id: 'role-2' },
					status: 'active',
					deletedAt: null
				}
			],
			activeMembership: {
				id: 'm-active',
				organization: { id: 'org-1' },
				role: { id: 'role-2' },
				status: 'active',
				permissions: {}
			}
		})
		userRepo.findStatusById.mockResolvedValue({
			name: 'DbName',
			surname: 'DbSurname',
			email: 'db@example.com',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		})
		sessionRepo.updateLastActivity.mockResolvedValue(true)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(jobMock.setUser).toHaveBeenCalledWith(
			expect.objectContaining({
				memberships: [expect.objectContaining({ id: 'm-active' })]
			})
		)
		expect(next).toHaveBeenCalledWith()
	})

	it('should default memberships to an empty list when the session context omits them', async () => {
		sessionRepo.getSessionMetadata.mockResolvedValue({
			sessionId: 's1',
			userId: 'u1',
			lastActivity: Date.now(),
			maxInactiveTime: 60 * 60,
			sessionStartTime: Date.now(),
			maxSessionTime: 60 * 60
		})
		sessionRepo.getSessionContext.mockResolvedValue({
			user: {
				id: 'u1',
				email: 'user@example.com',
				name: 'Name',
				surname: 'Test',
				status: 'active',
				config: {}
			},
			activeMembership: null
		})
		userRepo.findStatusById.mockResolvedValue({
			name: 'DbName',
			surname: 'DbSurname',
			email: 'db@example.com',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		})
		sessionRepo.updateLastActivity.mockResolvedValue(true)

		await authMiddleware(req as Request, res as Response, next as NextFunction)

		expect(jobMock.setUser).toHaveBeenCalledWith(
			expect.objectContaining({ memberships: [] })
		)
		expect(next).toHaveBeenCalledWith()
	})
})
