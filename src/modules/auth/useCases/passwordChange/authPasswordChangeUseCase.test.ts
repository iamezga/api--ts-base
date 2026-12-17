import { vi } from 'vitest'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { validator } from '@/services/validationService'
import { authPasswordChangeUseCaseRules } from './authPasswordChangeUseCaseRules'
import { AuthPasswordChangeUseCase } from './AuthPasswordChangeUseCase'
import { AuthPasswordChangeJobInterface } from './AuthPasswordChangeJobInterface'

describe('AuthPasswordChangeUseCase', () => {
	const userRepository = {
		findUserAuthDetailsByEmail: vi.fn(),
		update: vi.fn()
	}
	const sessionRepository = {
		deleteAllUserSessions: vi.fn()
	}
	const argon2 = {
		verify: vi.fn(),
		hash: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepository,
				session: sessionRepository
			}),
			libs: { argon2 },
			logger
		}) as unknown as DependencyContainer

	const makeJob = (
		overrides: Partial<{
			data: { currentPassword: string; newPassword: string }
		}> = {}
	): AuthPasswordChangeJobInterface =>
		({
			getData: () =>
				overrides.data ?? {
					currentPassword: 'CurrentPass123!',
					newPassword: 'NewSecurePass123!'
				},
			getUser: () => ({
				id: 'user-123',
				email: 'user@example.com'
			}),
			logger
		}) as unknown as AuthPasswordChangeJobInterface

	const mockAuthDetails = {
		id: 'user-123',
		email: 'user@example.com',
		passwordHash: 'current-hash',
		deletedAt: null
	}

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('rejects when the user auth details are not found', async () => {
		userRepository.findUserAuthDetailsByEmail.mockResolvedValue(null)

		const useCase = new AuthPasswordChangeUseCase(makeContainer())

		await expect(useCase.run(makeJob())).rejects.toMatchObject({
			message: 'User account is not active'
		})
		expect(argon2.verify).not.toHaveBeenCalled()
		expect(userRepository.update).not.toHaveBeenCalled()
		expect(sessionRepository.deleteAllUserSessions).not.toHaveBeenCalled()
	})

	it('rejects when the account is deleted', async () => {
		userRepository.findUserAuthDetailsByEmail.mockResolvedValue({
			...mockAuthDetails,
			deletedAt: new Date()
		})

		const useCase = new AuthPasswordChangeUseCase(makeContainer())

		await expect(useCase.run(makeJob())).rejects.toMatchObject({
			message: 'User account is not active'
		})
		expect(argon2.verify).not.toHaveBeenCalled()
	})

	it('rejects a wrong current password', async () => {
		userRepository.findUserAuthDetailsByEmail.mockResolvedValue(mockAuthDetails)
		argon2.verify.mockResolvedValue(false)

		const useCase = new AuthPasswordChangeUseCase(makeContainer())

		await expect(useCase.run(makeJob())).rejects.toMatchObject({
			message: 'Incorrect current password'
		})
		expect(argon2.hash).not.toHaveBeenCalled()
		expect(userRepository.update).not.toHaveBeenCalled()
		expect(sessionRepository.deleteAllUserSessions).not.toHaveBeenCalled()
	})

	it('changes the password and revokes ALL sessions', async () => {
		userRepository.findUserAuthDetailsByEmail.mockResolvedValue(mockAuthDetails)
		argon2.verify.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
		argon2.hash.mockResolvedValue('new-hash')
		userRepository.update.mockResolvedValue({})
		sessionRepository.deleteAllUserSessions.mockResolvedValue(undefined)

		const useCase = new AuthPasswordChangeUseCase(makeContainer())
		const result = await useCase.run(makeJob())

		expect(argon2.verify).toHaveBeenNthCalledWith(
			1,
			'current-hash',
			'CurrentPass123!'
		)
		expect(argon2.verify).toHaveBeenNthCalledWith(
			2,
			'current-hash',
			'NewSecurePass123!'
		)
		expect(argon2.hash).toHaveBeenCalledWith('NewSecurePass123!')
		expect(userRepository.update).toHaveBeenCalledWith('user-123', {
			passwordHash: 'new-hash'
		})
		expect(sessionRepository.deleteAllUserSessions).toHaveBeenCalledWith(
			'user-123'
		)
		expect(result.data.message).toBe('Password changed. Please log in again.')
		expect(result.metadata).toMatchObject({
			sessionsRevoked: true
		})
	})

	it('rejects password reuse', async () => {
		userRepository.findUserAuthDetailsByEmail.mockResolvedValue(mockAuthDetails)
		argon2.verify.mockResolvedValueOnce(true).mockResolvedValueOnce(true)

		const useCase = new AuthPasswordChangeUseCase(makeContainer())

		await expect(useCase.run(makeJob())).rejects.toMatchObject({
			message: 'New password must be different from your current password'
		})
		expect(argon2.hash).not.toHaveBeenCalled()
		expect(sessionRepository.deleteAllUserSessions).not.toHaveBeenCalled()
	})

	it('rejects weak new passwords through the password rules alias', async () => {
		const errors = await validator.validate(
			{
				currentPassword: 'CurrentPass123!',
				newPassword: 'short'
			},
			authPasswordChangeUseCaseRules.data
		)

		expect(errors).not.toEqual([])
		expect(errors[0]).toMatchObject({
			field: 'newPassword'
		})
	})
})
