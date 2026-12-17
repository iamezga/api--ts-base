import { vi } from 'vitest'
import { RedisClientType } from 'redis'
import {
	createContainerMock,
	createLoggerMock
} from '../../../test-utils/mocks'
import { PasswordRecoveryTokenRepository } from './PasswordRecoveryTokenRepository'

describe('PasswordRecoveryTokenRepository', () => {
	let repository: PasswordRecoveryTokenRepository
	let dbMock: {
		get: ReturnType<typeof vi.fn>
		sMembers: ReturnType<typeof vi.fn>
		multi: ReturnType<typeof vi.fn>
	}
	let multiChainMock: {
		sAdd: ReturnType<typeof vi.fn>
		setEx: ReturnType<typeof vi.fn>
		del: ReturnType<typeof vi.fn>
		sRem: ReturnType<typeof vi.fn>
		exec: ReturnType<typeof vi.fn>
	}
	let loggerMock: ReturnType<typeof createLoggerMock>
	let containerMock: ReturnType<typeof createContainerMock>

	beforeEach(() => {
		multiChainMock = {
			sAdd: vi.fn().mockReturnThis(),
			setEx: vi.fn().mockReturnThis(),
			del: vi.fn().mockReturnThis(),
			sRem: vi.fn().mockReturnThis(),
			exec: vi.fn()
		}
		dbMock = {
			get: vi.fn(),
			sMembers: vi.fn(),
			multi: vi.fn().mockReturnValue(multiChainMock)
		}

		loggerMock = createLoggerMock()
		containerMock = createContainerMock({ logger: loggerMock })

		repository = new PasswordRecoveryTokenRepository(
			dbMock as unknown as RedisClientType,
			containerMock
		)
	})

	it('should initialize repository and log debug', () => {
		expect(loggerMock.debug).toHaveBeenCalledWith(
			'Repository initialized: passwordRecoveryToken'
		)
	})

	describe('createToken', () => {
		it('should create a token and store it atomically', async () => {
			multiChainMock.exec.mockResolvedValue([1, 'OK'])

			const token = await repository.createToken('user-1', 3600)

			expect(token).toMatch(/^[0-9a-f]{64}$/)
			expect(multiChainMock.sAdd).toHaveBeenCalledWith(
				'user_recovery_tokens:user-1',
				token
			)
			expect(multiChainMock.setEx).toHaveBeenCalledWith(
				`password_recovery:${token}`,
				3600,
				'user-1'
			)
			expect(loggerMock.debug).toHaveBeenCalledWith(
				expect.objectContaining({ userId: 'user-1' }),
				'Password recovery token created'
			)
		})

		it('should throw when sAdd fails', async () => {
			multiChainMock.exec.mockResolvedValue([0, 'OK'])

			await expect(repository.createToken('user-1', 3600)).rejects.toThrow(
				'Failed to create password recovery token'
			)
		})

		it('should throw when setEx does not return OK', async () => {
			multiChainMock.exec.mockResolvedValue([1, 'NO'])

			await expect(repository.createToken('user-1', 3600)).rejects.toThrow(
				'Failed to create password recovery token'
			)
		})
	})

	describe('verifyAndGetUserId', () => {
		it('should return the user id for a valid token', async () => {
			dbMock.get.mockResolvedValue('user-1')

			const result = await repository.verifyAndGetUserId('token-1')

			expect(dbMock.get).toHaveBeenCalledWith('password_recovery:token-1')
			expect(result).toBe('user-1')
		})

		it('should return null for an invalid or expired token', async () => {
			dbMock.get.mockResolvedValue(null)

			const result = await repository.verifyAndGetUserId('bad-token')

			expect(result).toBeNull()
			expect(loggerMock.debug).toHaveBeenCalledWith(
				expect.objectContaining({ tokenLength: 'bad-token'.length }),
				'Invalid or expired recovery token'
			)
		})
	})

	describe('deleteToken', () => {
		it('should delete the token and remove it from the user set', async () => {
			dbMock.get.mockResolvedValue('user-1')
			multiChainMock.exec.mockResolvedValue([1, 1])

			const result = await repository.deleteToken('token-1')

			expect(multiChainMock.del).toHaveBeenCalledWith(
				'password_recovery:token-1'
			)
			expect(multiChainMock.sRem).toHaveBeenCalledWith(
				'user_recovery_tokens:user-1',
				'token-1'
			)
			expect(result).toBe(true)
			expect(loggerMock.debug).toHaveBeenCalledWith(
				expect.objectContaining({ userId: 'user-1' }),
				'Password recovery token deleted'
			)
		})

		it('should return false when the token does not exist', async () => {
			dbMock.get.mockResolvedValue(null)

			const result = await repository.deleteToken('missing')

			expect(result).toBe(false)
			expect(dbMock.multi).not.toHaveBeenCalled()
		})

		it('should return false when the atomic delete partially fails', async () => {
			dbMock.get.mockResolvedValue('user-1')
			multiChainMock.exec.mockResolvedValue([1, 0])

			const result = await repository.deleteToken('token-1')

			expect(result).toBe(false)
		})
	})

	describe('deleteAllUserTokens', () => {
		it('should return 0 when the user has no tokens', async () => {
			dbMock.sMembers.mockResolvedValue([])

			const result = await repository.deleteAllUserTokens('user-1')

			expect(result).toBe(0)
			expect(dbMock.multi).not.toHaveBeenCalled()
		})

		it('should delete all token keys and the user set', async () => {
			dbMock.sMembers.mockResolvedValue(['token-a', 'token-b'])
			multiChainMock.exec.mockResolvedValue([3, 1, 1])

			const result = await repository.deleteAllUserTokens('user-1')

			expect(multiChainMock.del).toHaveBeenCalledWith(
				'user_recovery_tokens:user-1'
			)
			expect(multiChainMock.del).toHaveBeenCalledWith(
				'password_recovery:token-a'
			)
			expect(multiChainMock.del).toHaveBeenCalledWith(
				'password_recovery:token-b'
			)
			expect(result).toBe(2)
			expect(loggerMock.debug).toHaveBeenCalledWith(
				expect.objectContaining({ userId: 'user-1', tokensDeleted: 2 }),
				'All password recovery tokens deleted for user'
			)
		})
	})
})
