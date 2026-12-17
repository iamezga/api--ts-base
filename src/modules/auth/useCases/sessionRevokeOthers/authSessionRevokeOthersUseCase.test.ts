import { vi } from 'vitest'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { AuthSessionRevokeOthersUseCase } from './AuthSessionRevokeOthersUseCase'
import { AuthSessionRevokeOthersJobInterface } from './AuthSessionRevokeOthersJobInterface'

describe('AuthSessionRevokeOthersUseCase', () => {
	const sessionRepository = {
		deleteOtherUserSessions: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				session: sessionRepository
			})
		}) as unknown as DependencyContainer

	const makeJob = (sessionId?: string): AuthSessionRevokeOthersJobInterface =>
		({
			getData: () => ({}),
			getUser: () => ({ id: 'user-123' }),
			getMeta: () => ({ sessionId }),
			getAttempts: () => 1,
			logger
		}) as unknown as AuthSessionRevokeOthersJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('revokes all other sessions and keeps the current session', async () => {
		sessionRepository.deleteOtherUserSessions.mockResolvedValue(undefined)

		const result = await new AuthSessionRevokeOthersUseCase(
			makeContainer()
		).run(makeJob('session-current'))

		expect(sessionRepository.deleteOtherUserSessions).toHaveBeenCalledWith(
			'user-123',
			'session-current'
		)
		expect(result.data.message).toBe('Other sessions revoked')
		expect(result.metadata?.currentSessionId).toBe('session-current')
	})

	it('fails safely when current session metadata is missing', async () => {
		await expect(
			new AuthSessionRevokeOthersUseCase(makeContainer()).run(makeJob())
		).rejects.toMatchObject({
			message: 'Session information not found'
		})
		expect(sessionRepository.deleteOtherUserSessions).not.toHaveBeenCalled()
	})
})
