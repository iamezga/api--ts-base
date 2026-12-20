import { vi } from 'vitest'
import { AppError, BadRequestError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { AuthLoginJobInterface } from './AuthLoginJobInterface'
import { AuthLoginUseCase } from './AuthLoginUseCase'
import { createRepositoryManagerMock } from '@/test-utils/mocks'

describe('AuthLoginUseCase', () => {
	const userRepo = {
		findUserAuthDetailsByEmail: vi.fn(),
		updateLastLogin: vi.fn()
	}
	const sessionRepo = { createSession: vi.fn() }
	const membershipRepo = { getPermissions: vi.fn() }
	const argon2 = { verify: vi.fn() }
	const jwt = { sign: vi.fn() }
	const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
	const auditService = { record: vi.fn() }
	const utilsGetTimeInSeconds = vi.fn()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepo,
				session: sessionRepo,
				membership: membershipRepo
			}),
			libs: { argon2, jwt },
			services: { auditService },
			utils: { getTimeInSeconds: utilsGetTimeInSeconds },
			config: {
				get: (key: string) => {
					if (key === 'jwt.expiresIn') return '24h'
					if (key === 'jwt.accessExpiresIn') return '15m'
					if (key === 'jwt.secret') return 'secret'
					return undefined
				}
			},
			logger
		}) as unknown as DependencyContainer

	const makeJob = (data: Record<string, unknown>) =>
		({
			getData: () => data,
			getMeta: () => ({ timestamp: new Date(), userAgent: 'agent' }),
			getUser: () => ({}),
			setUser: vi.fn(),
			updateMeta: vi.fn(),
			getAttempts: () => 1,
			logger
		}) as unknown as AuthLoginJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
		sessionRepo.createSession.mockResolvedValueOnce('session-id-123')
		jwt.sign.mockReturnValueOnce('token-jwt')
		utilsGetTimeInSeconds.mockReturnValueOnce(86400)
		auditService.record.mockResolvedValueOnce(undefined)
		membershipRepo.getPermissions.mockResolvedValue({})
	})

	it('should return empty permission validation data', async () => {
		const result = await AuthLoginUseCase.getPermissionValidationData(
			{} as unknown as AuthLoginJobInterface,
			{} as unknown as DependencyContainer
		)

		expect(result).toEqual({
			data: {},
			schema: {}
		})
	})

	it('should throw BadRequestError for non-existent user', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce(null)
		const useCase = new AuthLoginUseCase(makeContainer())
		await expect(
			useCase.run(makeJob({ email: 'nouser@mail.com', password: '123' }))
		).rejects.toBeInstanceOf(BadRequestError)
	})

	it('should throw BadRequestError for deleted user', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u2',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: new Date(),
			name: 'Test',
			surname: 'User',
			status: 'active',
			config: {},
			memberships: [],
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		const useCase = new AuthLoginUseCase(makeContainer())
		await expect(
			useCase.run(makeJob({ email: 'user@mail.com', password: '123' }))
		).rejects.toBeInstanceOf(BadRequestError)
	})

	it('should throw BadRequestError for invalid password', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			memberships: [],
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		argon2.verify.mockResolvedValueOnce(false)
		const useCase = new AuthLoginUseCase(makeContainer())
		await expect(
			useCase.run(makeJob({ email: 'user@mail.com', password: 'wrong' }))
		).rejects.toBeInstanceOf(BadRequestError)
	})

	it('should reject invited users with the generic credential error', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u-invited',
			email: 'invited@mail.com',
			passwordHash: 'sentinel-hash',
			deletedAt: null,
			name: 'Invited',
			surname: 'User',
			status: 'invited',
			config: {},
			memberships: [],
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		const useCase = new AuthLoginUseCase(makeContainer())

		await expect(
			useCase.run(makeJob({ email: 'invited@mail.com', password: 'anything' }))
		).rejects.toMatchObject({
			message: 'Incorrect credentials'
		})
		expect(argon2.verify).not.toHaveBeenCalled()
	})

	it('should return active memberships after successful login', async () => {
		const userData = {
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			memberships: [
				{
					id: 'm1',
					organization: {
						id: 'org1',
						name: 'Org 1',
						timezone: 'UTC'
					},
					role: { id: 'r1', name: 'Role 1', label: 'Admin' },
					status: 'active',
					isOwner: false,
					deletedAt: null
				},
				{
					id: 'm2',
					organization: {
						id: 'org2',
						name: 'Org 2',
						timezone: 'UTC'
					},
					role: { id: 'r2', name: 'Role 2', label: 'User' },
					status: 'pending',
					isOwner: false,
					deletedAt: null
				},
				{
					id: 'm3',
					organization: {
						id: 'org3',
						name: 'Org 3',
						timezone: 'UTC'
					},
					role: { id: 'r3', name: 'Role 3', label: 'Guest' },
					status: 'active',
					isOwner: true,
					deletedAt: new Date()
				}
			]
		}
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce(userData)
		argon2.verify.mockResolvedValueOnce(true)
		const useCase = new AuthLoginUseCase(makeContainer())
		const result = await useCase.run(
			makeJob({ email: 'user@mail.com', password: '123' })
		)
		expect(result.data.user.memberships).toHaveLength(3)
		expect(result.data.user.memberships[0]).toMatchObject({
			id: 'm1',
			organization: {
				id: 'org1',
				name: 'Org 1',
				timezone: 'UTC'
			},
			role: { id: 'r1', name: 'Role 1', label: 'Admin' },
			status: 'active',
			isOwner: false
		})
		expect(result.data.user).toMatchObject({
			id: 'u1',
			email: 'user@mail.com',
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {}
		})
		expect(result.data).toHaveProperty('token')
		expect(result.data.token).toBe('token-jwt')
	})

	it('should return empty memberships after successful login', async () => {
		const userData = {
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			memberships: null,
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		}
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce(userData)
		argon2.verify.mockResolvedValueOnce(true)
		const useCase = new AuthLoginUseCase(makeContainer())
		const result = await useCase.run(
			makeJob({ email: 'user@mail.com', password: '123' })
		)
		expect(result.data.user.memberships).toHaveLength(0)
		expect(result.data.user).toMatchObject({
			id: 'u1',
			email: 'user@mail.com',
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			memberships: []
		})
		expect(result.data).toHaveProperty('token')
		expect(result.data.token).toBe('token-jwt')
	})

	it('should auto-select the owned active membership and resolve its permissions', async () => {
		const permissions = { 'user.list': { key: 'user.list' } }
		membershipRepo.getPermissions.mockResolvedValue(permissions)
		const userData = {
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			memberships: [
				{
					id: 'm1',
					organization: {
						id: 'org1',
						name: 'Org 1',
						timezone: 'UTC'
					},
					role: { id: 'r1', name: 'member', label: 'Member' },
					status: 'active',
					isOwner: false,
					deletedAt: null
				},
				{
					id: 'm2',
					organization: {
						id: 'org2',
						name: 'Org 2',
						timezone: 'UTC'
					},
					role: { id: 'r2', name: 'owner', label: 'Owner' },
					status: 'active',
					isOwner: true,
					deletedAt: null
				}
			]
		}
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce(userData)
		argon2.verify.mockResolvedValueOnce(true)
		const job = makeJob({ email: 'user@mail.com', password: '123' })
		await new AuthLoginUseCase(makeContainer()).run(job)

		expect(membershipRepo.getPermissions).toHaveBeenCalledWith('m2')
		const sessionContext = sessionRepo.createSession.mock.calls[0][2]
		expect(sessionContext.activeMembership).toMatchObject({
			id: 'm2',
			organization: { id: 'org2' },
			role: { id: 'r2' },
			permissions
		})
		expect(job.setUser).toHaveBeenCalledWith(
			expect.objectContaining({
				membership: expect.objectContaining({
					id: 'm2',
					permissions
				})
			})
		)
	})

	it('should leave activeMembership null when the user has no active memberships', async () => {
		const userData = {
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			memberships: [
				{
					id: 'm1',
					organization: {
						id: 'org1',
						name: 'Org 1',
						timezone: 'UTC'
					},
					role: { id: 'r1', name: 'member', label: 'Member' },
					status: 'pending',
					isOwner: false,
					deletedAt: null
				}
			]
		}
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce(userData)
		argon2.verify.mockResolvedValueOnce(true)
		await new AuthLoginUseCase(makeContainer()).run(
			makeJob({ email: 'user@mail.com', password: '123' })
		)

		expect(membershipRepo.getPermissions).not.toHaveBeenCalled()
		expect(
			sessionRepo.createSession.mock.calls[0][2].activeMembership
		).toBeNull()
	})

	it('should throw AppError when session creation fails', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			memberships: [],
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		argon2.verify.mockResolvedValueOnce(true)
		sessionRepo.createSession.mockReset()
		sessionRepo.createSession.mockResolvedValueOnce(null)

		const useCase = new AuthLoginUseCase(makeContainer())
		await expect(
			useCase.run(makeJob({ email: 'user@mail.com', password: '123' }))
		).rejects.toBeInstanceOf(AppError)
	})

	it('should store a refresh-token hash in the session and issue a refresh cookie', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			memberships: [],
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		argon2.verify.mockResolvedValueOnce(true)
		const useCase = new AuthLoginUseCase(makeContainer())
		const result = await useCase.run(
			makeJob({ email: 'user@mail.com', password: '123' })
		)

		// Session metadata carries the SHA-256 hash of the refresh token
		const sessionMetadata = sessionRepo.createSession.mock.calls[0][1]
		expect(sessionMetadata.refreshTokenHash).toMatch(/^[0-9a-f]{64}$/)
		expect(sessionMetadata.maxSessionTime).toBe(86400)
		expect(sessionMetadata.maxInactiveTime).toBe(86400)

		// Access JWT uses the short-lived access TTL, not the session TTL
		expect(jwt.sign).toHaveBeenCalledWith(
			{ userId: 'u1', sessionId: 'session-id-123' },
			'secret',
			{ expiresIn: 900 }
		)
		expect(result.data.expiresIn).toBe(900)

		// Refresh cookie: httpOnly, sessionId.token format
		expect(result.cookies).toHaveLength(1)
		const cookie = result.cookies![0]
		expect(cookie.name).toBe('refresh_token')
		expect(cookie.value.startsWith('session-id-123.')).toBe(true)
		expect(cookie.options).toMatchObject({
			httpOnly: true,
			path: '/api/v1/auth'
		})
	})

	it('should stamp lastLogin on the user and in the session context', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			memberships: [],
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		argon2.verify.mockResolvedValueOnce(true)
		const job = makeJob({ email: 'user@mail.com', password: '123' })
		await new AuthLoginUseCase(makeContainer()).run(job)

		expect(userRepo.updateLastLogin).toHaveBeenCalledWith(
			'u1',
			expect.any(Date)
		)
		const sessionContext = sessionRepo.createSession.mock.calls[0][2]
		expect(sessionContext.user.lastLogin).toEqual(expect.any(Date))
		expect(job.setUser).toHaveBeenCalledWith(
			expect.objectContaining({ lastLogin: expect.any(Date) })
		)
	})

	it('should not fail login when stamping lastLogin fails', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			config: {},
			memberships: [],
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		argon2.verify.mockResolvedValueOnce(true)
		userRepo.updateLastLogin.mockRejectedValueOnce(new Error('db down'))

		const useCase = new AuthLoginUseCase(makeContainer())
		const result = await useCase.run(
			makeJob({ email: 'user@mail.com', password: '123' })
		)

		expect(result.data.token).toBe('token-jwt')
		expect(logger.warn).toHaveBeenCalledWith(
			expect.objectContaining({ userId: 'u1' }),
			'Failed to record lastLogin after session creation'
		)
	})

	it('should default config and memberships when user data omits them', async () => {
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'u1',
			email: 'user@mail.com',
			passwordHash: 'hash',
			deletedAt: null,
			name: 'John',
			surname: 'Doe',
			status: 'active',
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		argon2.verify.mockResolvedValueOnce(true)

		const useCase = new AuthLoginUseCase(makeContainer())
		const result = await useCase.run(
			makeJob({ email: 'user@mail.com', password: '123' })
		)

		expect(result.data.user.memberships).toEqual([])
		expect(result.data.user.config).toEqual({})
	})
})
