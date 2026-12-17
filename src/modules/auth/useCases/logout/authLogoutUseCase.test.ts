import { vi } from 'vitest'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { AuthLogoutJobInterface } from './AuthLogoutJobInterface'
import { AuthLogoutUseCase } from './AuthLogoutUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'

describe('AuthLogoutUseCase', () => {
	const sessionRepository = {
		deleteSession: vi.fn()
	}

	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				session: sessionRepository
			})
		}) as unknown as DependencyContainer

	const makeJob = (userId: string, sessionId: string): AuthLogoutJobInterface =>
		({
			getData: () => ({}),
			getUser: () => ({ id: userId }),
			getMeta: () => ({ sessionId }),
			logger
		}) as unknown as AuthLogoutJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('should have auth.logout permission', () => {
		expect(AuthLogoutUseCase.permission).toBe('auth.logout')
	})

	it('should return permission validation data', async () => {
		const mockJob = {
			getUser: () => ({ permissions: {} }),
			getMeta: () => ({})
		} as unknown as AuthLogoutJobInterface

		const result = await AuthLogoutUseCase.getPermissionValidationData(
			mockJob,
			{} as unknown as DependencyContainer
		)

		expect(result).toHaveProperty('data')
		expect(result).toHaveProperty('schema')
	})

	it('should successfully logout and delete session', async () => {
		const container = makeContainer()
		const useCase = new AuthLogoutUseCase(container)

		sessionRepository.deleteSession.mockResolvedValue(true)

		const job = makeJob('user-123', 'session-abc')
		const result = await useCase.run(job)

		// Verify session was deleted
		expect(sessionRepository.deleteSession).toHaveBeenCalledWith('session-abc')

		// Verify response
		expect(result.data.message).toBe('Logout successful')
		expect(result.metadata).toHaveProperty('loggedOutAt')
		expect(result.metadata?.sessionId).toBe('session-abc')

		// Refresh cookie is cleared on logout
		expect(result.cookies).toHaveLength(1)
		expect(result.cookies![0].name).toBe('refresh_token')
		expect(result.cookies![0].value).toBe('')
		expect(result.cookies![0].options?.expires).toEqual(new Date(0))
	})

	it('should handle already expired or non-existent session gracefully', async () => {
		const container = makeContainer()
		const useCase = new AuthLogoutUseCase(container)

		sessionRepository.deleteSession.mockResolvedValue(false)

		const job = makeJob('user-456', 'session-xyz')
		const result = await useCase.run(job)

		// Verify session deletion was attempted
		expect(sessionRepository.deleteSession).toHaveBeenCalledWith('session-xyz')

		// Should still return success
		expect(result.data.message).toBe('Logout successful')
		expect(result.metadata?.sessionId).toBe('session-xyz')
	})

	it('should throw error if sessionId is missing', async () => {
		const container = makeContainer()
		const useCase = new AuthLogoutUseCase(container)

		const jobWithoutSession = {
			getData: () => ({}),
			getUser: () => ({ id: 'user-789' }),
			getMeta: () => ({}), // No sessionId
			logger
		} as unknown as AuthLogoutJobInterface

		await expect(useCase.run(jobWithoutSession)).rejects.toThrow(
			'Session information not found'
		)

		expect(logger.error).toHaveBeenCalledWith(
			{ userId: 'user-789' },
			'Logout attempted without sessionId'
		)
	})
})
