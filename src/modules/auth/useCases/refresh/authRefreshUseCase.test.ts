import { vi } from 'vitest'
import { UnauthorizedError } from '@/errors'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import {
	buildRefreshCookieValue,
	hashRefreshToken,
	REFRESH_COOKIE_NAME
} from '@/utils/refreshToken'
import { AuthRefreshJobInterface } from './AuthRefreshJobInterface'
import { AuthRefreshUseCase } from './AuthRefreshUseCase'

describe('AuthRefreshUseCase', () => {
	const sessionRepository = {
		getSessionMetadata: vi.fn(),
		updateRefreshTokenHash: vi.fn(),
		updateLastActivity: vi.fn(),
		deleteSession: vi.fn()
	}
	const userRepository = {
		findStatusById: vi.fn()
	}
	const jwt = { sign: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				session: sessionRepository,
				user: userRepository
			}),
			libs: { jwt },
			config: {
				get: (key: string) => {
					if (key === 'jwt.expiresIn') return '7 days'
					if (key === 'jwt.accessExpiresIn') return '15m'
					if (key === 'jwt.secret') return 'secret'
					return undefined
				}
			},
			logger
		}) as unknown as DependencyContainer

	const makeJob = (cookieValue?: string): AuthRefreshJobInterface =>
		({
			getData: () => ({}),
			getMeta: () => ({
				cookies: cookieValue ? { [REFRESH_COOKIE_NAME]: cookieValue } : {}
			}),
			getAttempts: () => 1,
			logger
		}) as unknown as AuthRefreshJobInterface

	const validToken = 'refresh-token-value'
	const sessionId = 'session-123'
	const validCookie = buildRefreshCookieValue(sessionId, validToken)
	const validHash = hashRefreshToken(validToken)

	const sessionMetadata = {
		userId: 'user-1',
		sessionId,
		sessionStartTime: 1,
		lastActivity: 1,
		maxSessionTime: 604800,
		maxInactiveTime: 604800,
		refreshTokenHash: validHash
	}

	beforeEach(() => {
		vi.clearAllMocks()
		jwt.sign.mockReturnValue('new-access-token')
		sessionRepository.updateRefreshTokenHash.mockResolvedValue(true)
		sessionRepository.updateLastActivity.mockResolvedValue(true)
		userRepository.findStatusById.mockResolvedValue({
			status: 'active',
			deletedAt: null
		})
	})

	it('should return empty permission validation data', async () => {
		const result = await AuthRefreshUseCase.getPermissionValidationData(
			{} as unknown as AuthRefreshJobInterface,
			{} as unknown as DependencyContainer
		)
		expect(result).toEqual({ data: {}, schema: {} })
	})

	it('should throw UnauthorizedError when the refresh cookie is missing', async () => {
		const useCase = new AuthRefreshUseCase(makeContainer())
		await expect(useCase.run(makeJob())).rejects.toBeInstanceOf(
			UnauthorizedError
		)
		expect(sessionRepository.getSessionMetadata).not.toHaveBeenCalled()
	})

	it('should throw UnauthorizedError for a malformed cookie value', async () => {
		const useCase = new AuthRefreshUseCase(makeContainer())
		await expect(useCase.run(makeJob('no-dot-here'))).rejects.toBeInstanceOf(
			UnauthorizedError
		)
		expect(sessionRepository.getSessionMetadata).not.toHaveBeenCalled()
	})

	it('should throw UnauthorizedError when the session does not exist', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue(null)
		const useCase = new AuthRefreshUseCase(makeContainer())
		await expect(useCase.run(makeJob(validCookie))).rejects.toBeInstanceOf(
			UnauthorizedError
		)
		expect(sessionRepository.deleteSession).not.toHaveBeenCalled()
	})

	it('should throw UnauthorizedError when the session has no refresh hash', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue({
			...sessionMetadata,
			refreshTokenHash: undefined
		})
		const useCase = new AuthRefreshUseCase(makeContainer())
		await expect(useCase.run(makeJob(validCookie))).rejects.toBeInstanceOf(
			UnauthorizedError
		)
		expect(sessionRepository.deleteSession).not.toHaveBeenCalled()
	})

	it('should revoke the session on refresh-token reuse and throw UnauthorizedError', async () => {
		// The stored hash belongs to a rotated token — the presented one is stale.
		sessionRepository.getSessionMetadata.mockResolvedValue({
			...sessionMetadata,
			refreshTokenHash: hashRefreshToken('newer-token')
		})
		const useCase = new AuthRefreshUseCase(makeContainer())
		await expect(useCase.run(makeJob(validCookie))).rejects.toThrow(
			'Session revoked'
		)
		expect(sessionRepository.deleteSession).toHaveBeenCalledWith(sessionId)
		expect(sessionRepository.updateRefreshTokenHash).not.toHaveBeenCalled()
	})

	it('should revoke the session and throw when the user no longer exists', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue(sessionMetadata)
		userRepository.findStatusById.mockResolvedValue(null)
		const useCase = new AuthRefreshUseCase(makeContainer())
		await expect(useCase.run(makeJob(validCookie))).rejects.toBeInstanceOf(
			UnauthorizedError
		)
		expect(sessionRepository.deleteSession).toHaveBeenCalledWith(sessionId)
		expect(sessionRepository.updateRefreshTokenHash).not.toHaveBeenCalled()
		expect(jwt.sign).not.toHaveBeenCalled()
	})

	it('should revoke the session and throw when the user is not active', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue(sessionMetadata)
		userRepository.findStatusById.mockResolvedValue({
			status: 'suspended',
			deletedAt: null
		})
		const useCase = new AuthRefreshUseCase(makeContainer())
		await expect(useCase.run(makeJob(validCookie))).rejects.toBeInstanceOf(
			UnauthorizedError
		)
		expect(sessionRepository.deleteSession).toHaveBeenCalledWith(sessionId)
		expect(jwt.sign).not.toHaveBeenCalled()
	})

	it('should rotate the refresh token, slide activity and return a new access token + cookie', async () => {
		sessionRepository.getSessionMetadata.mockResolvedValue(sessionMetadata)
		const useCase = new AuthRefreshUseCase(makeContainer())
		const result = await useCase.run(makeJob(validCookie))

		// Refresh hash rotated: stored hash must differ from the presented token's hash
		const [updatedSessionId, storedHash, ttl] =
			sessionRepository.updateRefreshTokenHash.mock.calls[0]
		expect(updatedSessionId).toBe(sessionId)
		expect(storedHash).toMatch(/^[0-9a-f]{64}$/)
		expect(storedHash).not.toBe(validHash)
		expect(ttl).toBe(604800)

		expect(sessionRepository.updateLastActivity).toHaveBeenCalledWith(
			sessionId,
			604800
		)

		expect(jwt.sign).toHaveBeenCalledWith(
			{ userId: 'user-1', sessionId },
			'secret',
			{ expiresIn: 900 }
		)

		expect(result.data).toEqual({
			token: 'new-access-token',
			tokenType: 'Bearer',
			expiresIn: 900
		})

		expect(result.cookies).toHaveLength(1)
		const cookie = result.cookies![0]
		expect(cookie.name).toBe(REFRESH_COOKIE_NAME)
		// Cookie carries the NEW token, not the presented one
		expect(cookie.value.startsWith(`${sessionId}.`)).toBe(true)
		expect(cookie.value).not.toBe(validCookie)
		expect(cookie.options).toMatchObject({
			httpOnly: true,
			path: '/api/v1/auth'
		})
	})
})
