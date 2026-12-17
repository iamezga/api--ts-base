import { vi } from 'vitest'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { BadRequestError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { AuthPasswordResetJobInterface } from './AuthPasswordResetJobInterface'
import { AuthPasswordResetUseCase } from './AuthPasswordResetUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'

describe('AuthPasswordResetUseCase', () => {
	const userRepo = {
		findById: vi.fn(),
		findUserAuthDetailsByEmail: vi.fn(),
		update: vi.fn()
	}

	const passwordRecoveryTokenRepo = {
		verifyAndGetUserId: vi.fn(),
		deleteToken: vi.fn(),
		deleteAllUserTokens: vi.fn()
	}

	const sessionRepo = {
		deleteAllUserSessions: vi.fn()
	}

	const argon2 = {
		verify: vi.fn(),
		hash: vi.fn()
	}

	const jobService = {
		dispatchUseCase: vi.fn().mockResolvedValue(undefined),
		dispatchJobScript: vi.fn().mockResolvedValue(undefined)
	}

	const sagaRepo = {
		create: vi.fn(),
		updateStepStatus: vi.fn().mockResolvedValue(undefined),
		updateInstanceStatus: vi.fn().mockResolvedValue(undefined)
	}

	const transactionRunner = {
		withTransaction: vi.fn(async operation => operation({}))
	}

	const config = {
		get: vi.fn((key: string) => {
			if (key === 'appName') return 'TestApp'
			if (key === 'email.supportEmail') return 'support@example.com'
			return ''
		})
	}

	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepo,
				passwordRecoveryToken: passwordRecoveryTokenRepo,
				session: sessionRepo,
				saga: sagaRepo
			}),
			services: {
				jobService,
				transactionRunner
			},
			libs: {
				argon2
			},
			config,
			logger
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown>
	): AuthPasswordResetJobInterface =>
		({
			getData: () => data,
			getId: () => 'password-reset-job',
			getAttempts: () => 0,
			setData: vi.fn((newData: Record<string, unknown>) => {
				Object.assign(data, newData)
			}),
			logger
		}) as unknown as AuthPasswordResetJobInterface

	const validToken = 'a'.repeat(64)
	const newPassword = 'newSecurePassword123'

	beforeEach(() => {
		vi.clearAllMocks()
		sagaRepo.create.mockResolvedValue({
			id: 'password-reset-saga',
			type: 'auth.passwordReset.v1',
			status: 'pending',
			context: { userId: 'user-123', email: 'user@example.com' },
			createdAt: new Date(),
			updatedAt: new Date(),
			steps: []
		})
	})

	it('should have undefined permission for public use case', () => {
		expect(AuthPasswordResetUseCase.permission).toBeUndefined()
	})

	it('should return empty permission validation data', async () => {
		const result = await AuthPasswordResetUseCase.getPermissionValidationData(
			{} as unknown as AuthPasswordResetJobInterface,
			{} as unknown as DependencyContainer
		)

		expect(result).toEqual({
			data: {},
			schema: {}
		})
	})

	it('should reset password successfully', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValueOnce('hashed-password')
		userRepo.update.mockResolvedValueOnce(mockUser)
		passwordRecoveryTokenRepo.deleteToken.mockResolvedValueOnce(1)
		passwordRecoveryTokenRepo.deleteAllUserTokens.mockResolvedValueOnce(
			undefined
		)
		sessionRepo.deleteAllUserSessions.mockResolvedValueOnce(undefined)
		jobService.dispatchUseCase.mockResolvedValueOnce(undefined)

		const job = makeJob({ token: validToken, password: newPassword })
		const result = await useCase.run(job)

		// Verify token verification
		expect(passwordRecoveryTokenRepo.verifyAndGetUserId).toHaveBeenCalledWith(
			validToken
		)

		// Verify user lookup
		expect(userRepo.findById).toHaveBeenCalledWith('user-123')

		// Verify password hashing
		expect(argon2.verify).toHaveBeenCalledWith(
			'current-password-hash',
			newPassword
		)
		expect(argon2.hash).toHaveBeenCalledWith(newPassword)

		// Verify password update
		expect(userRepo.update).toHaveBeenCalledWith(
			'user-123',
			{
				passwordHash: 'hashed-password'
			},
			expect.any(Object)
		)

		// Verify token deletion
		expect(passwordRecoveryTokenRepo.deleteToken).toHaveBeenCalledWith(
			validToken
		)

		// Verify all user tokens deleted
		expect(passwordRecoveryTokenRepo.deleteAllUserTokens).toHaveBeenCalledWith(
			'user-123'
		)

		// Verify sessions invalidated
		expect(sessionRepo.deleteAllUserSessions).toHaveBeenCalledWith('user-123')

		// Verify confirmation email job dispatched
		expect(jobService.dispatchUseCase).toHaveBeenCalledWith(
			'emails',
			STABLE_USE_CASE_IDS.auth.sendPasswordResetConfirmationEmail,
			expect.objectContaining({
				getData: expect.any(Function)
			}),
			{
				priority: 8,
				attempts: 5
			}
		)

		expect(result.data.message).toContain('reset successfully')
		expect(result.metadata).toBeDefined()
		expect(result.metadata).toHaveProperty('resetAt')
		expect(result.metadata).toHaveProperty('sessionsInvalidated')
	})

	it('should keep reset successful when post-commit recovery cleanup fails', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)
		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValueOnce('hashed-password')
		passwordRecoveryTokenRepo.deleteToken.mockRejectedValueOnce(
			new Error('redis unavailable')
		)

		const job = makeJob({ token: validToken, password: newPassword })
		const result = await useCase.run(job)

		expect(result.data.message).toContain('reset successfully')
		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'password-reset-saga',
			'consumeRecoveryTokens',
			expect.objectContaining({
				status: 'failed',
				lastError: 'redis unavailable',
				attempts: 1
			})
		)
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'password-reset-saga',
			'in-progress'
		)
		expect(jobService.dispatchJobScript).toHaveBeenCalledWith(
			'maintenance',
			'SagaReconcileJob',
			expect.any(Object),
			expect.objectContaining({ delayMs: 60_000, attempts: 5 })
		)
	})

	it('should keep reset successful when session revocation fails', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)
		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValueOnce('hashed-password')
		sessionRepo.deleteAllUserSessions.mockRejectedValueOnce(
			new Error('redis sessions down')
		)

		const job = makeJob({ token: validToken, password: newPassword })
		const result = await useCase.run(job)

		expect(result.data.message).toContain('reset successfully')
		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'password-reset-saga',
			'revokeSessions',
			expect.objectContaining({
				status: 'failed',
				lastError: 'redis sessions down'
			})
		)
		// Confirmation email still dispatched and marked completed.
		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'password-reset-saga',
			'sendConfirmation',
			expect.objectContaining({ status: 'completed' })
		)
		// Instance stays in-progress for the reconciler.
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'password-reset-saga',
			'in-progress'
		)
		expect(sagaRepo.updateInstanceStatus).not.toHaveBeenCalledWith(
			'password-reset-saga',
			'completed'
		)
	})

	it('should keep reset successful when confirmation dispatch fails', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)
		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValueOnce('hashed-password')
		jobService.dispatchUseCase.mockRejectedValueOnce(new Error('queue down'))

		const job = makeJob({ token: validToken, password: newPassword })
		const result = await useCase.run(job)

		expect(result.data.message).toContain('reset successfully')
		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'password-reset-saga',
			'sendConfirmation',
			expect.objectContaining({
				status: 'failed',
				lastError: 'queue down'
			})
		)
	})

	it('should survive saga bookkeeping and reconciler dispatch failures', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)
		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValueOnce('hashed-password')
		// consumeRecoveryTokens completes (updateStepStatus call #1 succeeds),
		// revokeSessions fails with a non-Error, its failure-marking update
		// (call #2) throws, and the reconciler dispatch also throws.
		sessionRepo.deleteAllUserSessions.mockRejectedValueOnce('redis gone')
		sagaRepo.updateStepStatus
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error('saga db down'))
		jobService.dispatchJobScript.mockRejectedValueOnce(new Error('queue down'))

		const job = makeJob({ token: validToken, password: newPassword })
		const result = await useCase.run(job)

		expect(result.data.message).toContain('reset successfully')
		expect(logger.error).toHaveBeenCalledWith(
			expect.objectContaining({ sagaId: 'password-reset-saga' }),
			'Failed to persist password-reset recovery step failure'
		)
		expect(logger.error).toHaveBeenCalledWith(
			expect.objectContaining({ sagaId: 'password-reset-saga' }),
			'Failed to dispatch password-reset saga reconciler'
		)
	})

	it('should throw BadRequestError for invalid token', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(null)

		const job = makeJob({ token: validToken, password: newPassword })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
		await expect(useCase.run(job)).rejects.toThrow('Invalid or expired')

		// Should not update password
		expect(userRepo.update).not.toHaveBeenCalled()
	})

	it('should throw BadRequestError for expired token', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(null)

		const job = makeJob({ token: validToken, password: newPassword })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
	})

	it('should throw BadRequestError if user not found', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(null)

		const job = makeJob({ token: validToken, password: newPassword })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
	})

	it('should throw BadRequestError if user is inactive', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'inactive', // Inactive
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)

		const job = makeJob({ token: validToken, password: newPassword })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
	})

	it('should throw BadRequestError if user is deleted', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: new Date() // Deleted
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)

		const job = makeJob({ token: validToken, password: newPassword })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
	})

	it('should handle case with no active sessions', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValueOnce('hashed-password')
		userRepo.update.mockResolvedValueOnce(mockUser)
		passwordRecoveryTokenRepo.deleteToken.mockResolvedValueOnce(1)
		passwordRecoveryTokenRepo.deleteAllUserTokens.mockResolvedValueOnce(
			undefined
		)
		sessionRepo.deleteAllUserSessions.mockResolvedValueOnce(undefined)
		jobService.dispatchUseCase.mockResolvedValueOnce(undefined)

		const job = makeJob({ token: validToken, password: newPassword })
		const result = await useCase.run(job)

		// Should still succeed
		expect(result.data.message).toContain('reset successfully')
		expect(result.metadata).toBeDefined()
		expect(result.metadata).toHaveProperty('sessionsInvalidated')
	})

	it('should delete token after use (one-time use)', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValueOnce('hashed-password')
		userRepo.update.mockResolvedValueOnce(mockUser)
		passwordRecoveryTokenRepo.deleteToken.mockResolvedValueOnce(1)
		passwordRecoveryTokenRepo.deleteAllUserTokens.mockResolvedValueOnce(
			undefined
		)
		sessionRepo.deleteAllUserSessions.mockResolvedValueOnce(undefined)
		jobService.dispatchUseCase.mockResolvedValueOnce(undefined)

		const job = makeJob({ token: validToken, password: newPassword })
		await useCase.run(job)

		// Verify token was deleted
		expect(passwordRecoveryTokenRepo.deleteToken).toHaveBeenCalledWith(
			validToken
		)
	})

	it('should throw BadRequestError if auth details are missing', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce(null)

		const job = makeJob({ token: validToken, password: newPassword })
		const promise = useCase.run(job)

		await expect(promise).rejects.toThrow(BadRequestError)
		await expect(promise).rejects.toThrow('User account is not active')
		expect(userRepo.update).not.toHaveBeenCalled()
	})

	it('should reject password reuse', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordResetUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValueOnce(
			'user-123'
		)
		userRepo.findById.mockResolvedValueOnce(mockUser)
		userRepo.findUserAuthDetailsByEmail.mockResolvedValueOnce({
			id: 'user-123',
			email: 'user@example.com',
			passwordHash: 'current-password-hash',
			deletedAt: null
		})
		argon2.verify.mockResolvedValueOnce(true)

		const job = makeJob({ token: validToken, password: newPassword })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
		expect(argon2.hash).not.toHaveBeenCalled()
		expect(userRepo.update).not.toHaveBeenCalled()
		expect(passwordRecoveryTokenRepo.deleteToken).not.toHaveBeenCalled()
	})
})
