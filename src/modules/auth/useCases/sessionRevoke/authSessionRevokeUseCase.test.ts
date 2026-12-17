import { vi } from 'vitest'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { AuthSessionRevokeUseCase } from './AuthSessionRevokeUseCase'
import { AuthSessionRevokeJobInterface } from './AuthSessionRevokeJobInterface'

describe('AuthSessionRevokeUseCase', () => {
	const sessionRepository = {
		getSessionMetadata: vi.fn(),
		deleteSession: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				session: sessionRepository
			})
		}) as unknown as DependencyContainer

	const makeJob = (sessionId: string): AuthSessionRevokeJobInterface =>
		({
			getData: () => ({ sessionId }),
			getUser: () => ({ id: 'user-123' }),
			getAttempts: () => 1,
			logger
		}) as unknown as AuthSessionRevokeJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('revokes a session owned by the authenticated user, including the current session', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue({
			sessionId: 'session-current',
			userId: 'user-123'
		})
		sessionRepository.deleteSession.mockResolvedValue(true)

		const result = await new AuthSessionRevokeUseCase(makeContainer()).run(
			makeJob('session-current')
		)

		expect(sessionRepository.deleteSession).toHaveBeenCalledWith(
			'session-current'
		)
		expect(result.data.message).toBe('Session revoked')
	})

	it('rejects a foreign session without leaking its existence', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue({
			sessionId: 'session-foreign',
			userId: 'user-456'
		})

		await expect(
			new AuthSessionRevokeUseCase(makeContainer()).run(
				makeJob('session-foreign')
			)
		).rejects.toMatchObject({
			message: "Session 'session-foreign' not found"
		})
		expect(sessionRepository.deleteSession).not.toHaveBeenCalled()
	})

	it('returns not found for an expired or unknown session', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue(null)

		await expect(
			new AuthSessionRevokeUseCase(makeContainer()).run(
				makeJob('session-missing')
			)
		).rejects.toMatchObject({
			message: "Session 'session-missing' not found"
		})
	})
})
