import { vi } from 'vitest'
import { BadRequestError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { AuthPasswordRecoveryVerifyJobInterface } from './AuthPasswordRecoveryVerifyJobInterface'
import { AuthPasswordRecoveryVerifyUseCase } from './AuthPasswordRecoveryVerifyUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'

describe('AuthPasswordRecoveryVerifyUseCase', () => {
	const userRepo = {
		findById: vi.fn()
	}

	const passwordRecoveryTokenRepo = {
		verifyAndGetUserId: vi.fn()
	}

	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepo,
				passwordRecoveryToken: passwordRecoveryTokenRepo
			}),
			logger
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown>
	): AuthPasswordRecoveryVerifyJobInterface =>
		({
			getData: () => data,
			logger
		}) as unknown as AuthPasswordRecoveryVerifyJobInterface

	const validToken = 'a'.repeat(64) // 64 char hex token

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('should have undefined permission for public use case', () => {
		expect(AuthPasswordRecoveryVerifyUseCase.permission).toBeUndefined()
	})

	it('should return empty permission validation data', async () => {
		const result =
			await AuthPasswordRecoveryVerifyUseCase.getPermissionValidationData(
				{} as unknown as AuthPasswordRecoveryVerifyJobInterface,
				{} as unknown as DependencyContainer
			)

		expect(result).toEqual({
			data: {},
			schema: {}
		})
	})

	it('should verify valid token and return masked email', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordRecoveryVerifyUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'john.doe@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValue('user-123')
		userRepo.findById.mockResolvedValue(mockUser)

		const job = makeJob({ token: validToken })
		const result = await useCase.run(job)

		// Verify token lookup via repository
		expect(passwordRecoveryTokenRepo.verifyAndGetUserId).toHaveBeenCalledWith(
			validToken
		)

		// Verify user lookup
		expect(userRepo.findById).toHaveBeenCalledWith('user-123')

		expect(result.data.valid).toBe(true)
		expect(result.data.email).toBe('j*******@example.com') // Masked
		expect(result.data.name).toBe('John Doe')
		expect(result.metadata).toHaveProperty('verifiedAt')
	})

	it('should throw BadRequestError for invalid token', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordRecoveryVerifyUseCase(container)

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValue(null) // Token not found

		const job = makeJob({ token: validToken })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
		await expect(useCase.run(job)).rejects.toThrow('Invalid or expired')
	})

	it('should throw BadRequestError for expired token', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordRecoveryVerifyUseCase(container)

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValue(null) // Expired

		const job = makeJob({ token: validToken })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
	})

	it('should throw BadRequestError if user not found', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordRecoveryVerifyUseCase(container)

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValue('user-123')
		userRepo.findById.mockResolvedValue(null) // User deleted

		const job = makeJob({ token: validToken })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
		await expect(useCase.run(job)).rejects.toThrow('not active')
	})

	it('should throw BadRequestError if user is inactive', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordRecoveryVerifyUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'inactive', // Inactive
			deletedAt: null
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValue('user-123')
		userRepo.findById.mockResolvedValue(mockUser)

		const job = makeJob({ token: validToken })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
		await expect(useCase.run(job)).rejects.toThrow('not active')
	})

	it('should throw BadRequestError if user is deleted', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordRecoveryVerifyUseCase(container)

		const mockUser = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'John Doe',
			status: 'active',
			deletedAt: new Date() // Deleted
		}

		passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValue('user-123')
		userRepo.findById.mockResolvedValue(mockUser)

		const job = makeJob({ token: validToken })

		await expect(useCase.run(job)).rejects.toThrow(BadRequestError)
	})

	it('should mask email correctly for different formats', async () => {
		const container = makeContainer()
		const useCase = new AuthPasswordRecoveryVerifyUseCase(container)

		const testCases = [
			{ email: 'a@example.com', expected: 'a@example.com' }, // Single char
			{ email: 'ab@example.com', expected: 'a*@example.com' },
			{ email: 'john@example.com', expected: 'j***@example.com' },
			{
				email: 'very.long.email@example.com',
				expected: 'v**************@example.com'
			}
		]

		for (const testCase of testCases) {
			const mockUser = {
				id: 'user-123',
				email: testCase.email,
				name: 'Test User',
				status: 'active',
				deletedAt: null
			}

			passwordRecoveryTokenRepo.verifyAndGetUserId.mockResolvedValue('user-123')
			userRepo.findById.mockResolvedValue(mockUser)

			const job = makeJob({ token: validToken })
			const result = await useCase.run(job)

			expect(result.data.email).toBe(testCase.expected)

			vi.clearAllMocks()
		}
	})
})
