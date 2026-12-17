import { vi } from 'vitest'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { AuthSessionListUseCase } from './AuthSessionListUseCase'
import { AuthSessionListJobInterface } from './AuthSessionListJobInterface'

describe('AuthSessionListUseCase', () => {
	const sessionRepository = {
		getUserSessionIds: vi.fn(),
		getSessionMetadata: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				session: sessionRepository
			})
		}) as unknown as DependencyContainer

	const makeJob = (): AuthSessionListJobInterface =>
		({
			getUser: () => ({ id: 'user-123' }),
			getMeta: () => ({ sessionId: 'session-current' }),
			getAttempts: () => 1,
			logger
		}) as unknown as AuthSessionListJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('lists only sessions owned by the authenticated user', async () => {
		sessionRepository.getUserSessionIds.mockResolvedValue([
			'session-current',
			'session-other',
			'session-foreign'
		])
		sessionRepository.getSessionMetadata.mockImplementation(
			async (sessionId: string) =>
				sessionId === 'session-foreign'
					? { sessionId, userId: 'other-user' }
					: {
							sessionId,
							userId: 'user-123',
							sessionStartTime: 1000,
							lastActivity: 2000,
							maxSessionTime: 3600,
							maxInactiveTime: 1800,
							ip: '127.0.0.1',
							userAgent: 'Test Browser'
						}
		)

		const result = await new AuthSessionListUseCase(makeContainer()).run(
			makeJob()
		)

		expect(result.data).toHaveLength(2)
		expect(result.data[0]).toMatchObject({
			sessionId: 'session-current',
			isCurrent: true,
			ip: '127.0.0.1',
			userAgent: 'Test Browser'
		})
		expect(result.data[1]).toMatchObject({
			sessionId: 'session-other',
			isCurrent: false
		})
	})

	it('skips sessions with missing metadata and omits absent ip/userAgent', async () => {
		sessionRepository.getUserSessionIds.mockResolvedValue([
			'session-expired',
			'session-no-device'
		])
		sessionRepository.getSessionMetadata.mockImplementation(
			async (sessionId: string) =>
				sessionId === 'session-expired'
					? null
					: {
							sessionId,
							userId: 'user-123',
							sessionStartTime: 1000,
							lastActivity: 2000,
							maxSessionTime: 3600,
							maxInactiveTime: 1800
						}
		)

		const result = await new AuthSessionListUseCase(makeContainer()).run(
			makeJob()
		)

		expect(result.data).toHaveLength(1)
		expect(result.data[0]).toMatchObject({
			sessionId: 'session-no-device',
			isCurrent: false
		})
		expect(result.data[0]).not.toHaveProperty('ip')
		expect(result.data[0]).not.toHaveProperty('userAgent')
		expect(result.metadata?.sessionCount).toBe(1)
	})

	it('returns an empty list when the user has no active sessions', async () => {
		sessionRepository.getUserSessionIds.mockResolvedValue([])

		const result = await new AuthSessionListUseCase(makeContainer()).run(
			makeJob()
		)

		expect(result.data).toEqual([])
		expect(result.metadata?.sessionCount).toBe(0)
	})
})
