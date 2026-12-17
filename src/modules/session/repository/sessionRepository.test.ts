import { RedisClientType } from 'redis'
import { Mocked, vi } from 'vitest'
import {
	createContainerMock,
	createLoggerMock
} from '../../../test-utils/mocks'
import {
	SessionContext,
	SessionMetadata,
	SessionMetadataInput
} from '../entities/Session'
import { SessionRepository } from '../repository/SessionRepository'

vi.mock('node:crypto', () => ({
	randomUUID: vi.fn(() => 'session-uuid-123')
}))

describe('SessionRepository', () => {
	let repository: SessionRepository
	let dbMock: Mocked<RedisClientType>
	type RedisMultiMock = {
		sAdd: ReturnType<typeof vi.fn>
		set: ReturnType<typeof vi.fn>
		del: ReturnType<typeof vi.fn>
		sRem: ReturnType<typeof vi.fn>
		expire: ReturnType<typeof vi.fn>
		exec: ReturnType<typeof vi.fn>
	}
	let multiMock: RedisMultiMock
	let loggerMock: ReturnType<typeof createLoggerMock>

	const baseSessionMetadata: SessionMetadataInput = {
		userId: 'u1',
		sessionStartTime: 1000,
		lastActivity: 1000,
		maxSessionTime: 3600,
		maxInactiveTime: 1800
	}

	const baseSessionContext: SessionContext = {
		user: {
			id: 'u1',
			email: 'test@test.com',
			name: 'Test',
			surname: 'User',
			status: 'active',
			config: {},
			lastLogin: null
		},
		memberships: [],
		activeMembership: null
	}

	beforeEach(() => {
		multiMock = {
			sAdd: vi.fn().mockReturnThis(),
			set: vi.fn().mockReturnThis(),
			del: vi.fn().mockReturnThis(),
			sRem: vi.fn().mockReturnThis(),
			expire: vi.fn().mockReturnThis(),
			exec: vi.fn()
		}

		dbMock = {
			set: vi.fn(),
			get: vi.fn(),
			sAdd: vi.fn(),
			sRem: vi.fn(),
			del: vi.fn(),
			sMembers: vi.fn(),
			sCard: vi.fn(),
			multi: vi.fn().mockReturnValue(multiMock)
		} as unknown as Mocked<RedisClientType>

		loggerMock = createLoggerMock()

		const containerMock = createContainerMock({ logger: loggerMock })

		repository = new SessionRepository(
			dbMock as unknown as RedisClientType,
			containerMock
		)
	})

	it('should create a session and return sessionId', async () => {
		multiMock.exec.mockResolvedValue([1, 'OK', 'OK'])
		const result = await repository.createSession(
			'u1',
			baseSessionMetadata,
			baseSessionContext,
			3600
		)

		expect(dbMock.multi).toHaveBeenCalled()
		expect(multiMock.sAdd).toHaveBeenCalledWith(
			'user:sessions:u1',
			'session-uuid-123'
		)
		expect(multiMock.set).toHaveBeenCalledWith(
			'session:metadata:session-uuid-123',
			expect.any(String),
			{ EX: 3600 }
		)
		expect(multiMock.set).toHaveBeenCalledWith(
			'session:context:session-uuid-123',
			expect.any(String),
			{ EX: 3600 }
		)
		expect(result).toBe('session-uuid-123')
	})

	it('should return null from createSession if transaction fails', async () => {
		multiMock.exec.mockResolvedValue([0, 'ERR', 'ERR'])

		const result = await repository.createSession(
			'u1',
			baseSessionMetadata,
			baseSessionContext,
			3600
		)
		expect(result).toBeNull()
	})

	it('should return null when deserialize fails (catch branch)', async () => {
		const invalidJson = '{ this is not valid json }'
		const result = (
			repository as unknown as {
				deserialize: (input: string | null) => unknown
			}
		).deserialize(invalidJson)
		expect(result).toBeNull()
	})

	it('should deserialize valid JSON', () => {
		const obj = { sessionId: 's1', userId: 'u1' }
		const serialized = JSON.stringify(obj)
		const result = (
			repository as unknown as {
				deserialize: (input: string | null) => unknown
			}
		).deserialize(serialized)
		expect(result).toEqual(obj)
	})

	it('should get user session ids', async () => {
		dbMock.sMembers.mockResolvedValue(['sess1', 'sess2'])
		const result = await repository.getUserSessionIds('u1')
		expect(result).toEqual(['sess1', 'sess2'])
		expect(dbMock.sMembers).toHaveBeenCalledWith('user:sessions:u1')
	})

	it('should return session metadata or null', async () => {
		const metadata = { ...baseSessionMetadata, sessionId: 's1' }
		dbMock.get.mockResolvedValue(JSON.stringify(metadata))
		const result = await repository.getSessionMetadata('s1')
		expect(result).toEqual(metadata)

		dbMock.get.mockResolvedValue(null)
		const nullResult = await repository.getSessionMetadata('s2')
		expect(nullResult).toBeNull()
	})

	it('should return session context or null', async () => {
		dbMock.get.mockResolvedValue(JSON.stringify(baseSessionContext))
		const result = await repository.getSessionContext('s1')
		expect(result).toEqual(baseSessionContext)

		dbMock.get.mockResolvedValue(null)
		const nullResult = await repository.getSessionContext('s2')
		expect(nullResult).toBeNull()
	})

	it('should update session context', async () => {
		dbMock.set.mockResolvedValue('OK')
		const result = await repository.updateSessionContext(
			's1',
			baseSessionContext,
			1800
		)

		expect(dbMock.set).toHaveBeenCalledWith(
			'session:context:s1',
			expect.any(String),
			{ EX: 1800 }
		)
		expect(result).toBe(true)
	})

	it('should return boolean for active sessions', async () => {
		dbMock.sCard.mockResolvedValue(3)
		const active = await repository.hasActiveSessions('u1')
		expect(active).toBe(true)

		dbMock.sCard.mockResolvedValue(0)
		const inactive = await repository.hasActiveSessions('u2')
		expect(inactive).toBe(false)
	})

	it('should delete a session and return boolean', async () => {
		const sessionMetadata = { ...baseSessionMetadata, sessionId: 's1' }
		vi.spyOn(repository, 'getSessionMetadata').mockResolvedValue(
			sessionMetadata
		)

		multiMock.exec.mockResolvedValue([1, 1, 1])
		const result = await repository.deleteSession('s1')
		expect(result).toBe(true)
		expect(multiMock.del).toHaveBeenCalledWith('session:metadata:s1')
		expect(multiMock.del).toHaveBeenCalledWith('session:context:s1')
		expect(multiMock.sRem).toHaveBeenCalledWith('user:sessions:u1', 's1')

		vi.spyOn(repository, 'getSessionMetadata').mockResolvedValue(null)
		const failResult = await repository.deleteSession('s2')
		expect(failResult).toBe(false)
	})

	it('should delete all user sessions', async () => {
		dbMock.sMembers.mockResolvedValue(['s1', 's2'])
		multiMock.exec.mockResolvedValue([])
		await repository.deleteAllUserSessions('u1')
		expect(dbMock.multi).toHaveBeenCalled()
		expect(multiMock.del).toHaveBeenCalledWith('user:sessions:u1')
		expect(multiMock.del).toHaveBeenCalledWith('session:metadata:s1')
		expect(multiMock.del).toHaveBeenCalledWith('session:context:s1')
		expect(multiMock.del).toHaveBeenCalledWith('session:metadata:s2')
		expect(multiMock.del).toHaveBeenCalledWith('session:context:s2')

		dbMock.sMembers.mockResolvedValue([])
		await repository.deleteAllUserSessions('u2')
	})

	it('should delete other user sessions and keep the current session', async () => {
		dbMock.sMembers.mockResolvedValue(['s1', 's2', 's3'])
		multiMock.exec.mockResolvedValue([])

		await repository.deleteOtherUserSessions('u1', 's2')

		expect(multiMock.sRem).toHaveBeenCalledWith('user:sessions:u1', 's1')
		expect(multiMock.sRem).toHaveBeenCalledWith('user:sessions:u1', 's3')
		expect(multiMock.sRem).not.toHaveBeenCalledWith('user:sessions:u1', 's2')
		expect(multiMock.del).toHaveBeenCalledWith('session:metadata:s1')
		expect(multiMock.del).toHaveBeenCalledWith('session:context:s1')
		expect(multiMock.del).toHaveBeenCalledWith('session:metadata:s3')
		expect(multiMock.del).toHaveBeenCalledWith('session:context:s3')
		expect(multiMock.del).not.toHaveBeenCalledWith('session:metadata:s2')
		expect(multiMock.del).not.toHaveBeenCalledWith('session:context:s2')
	})

	it('should no-op when the user has no other sessions', async () => {
		dbMock.sMembers.mockResolvedValue(['s2'])

		await repository.deleteOtherUserSessions('u1', 's2')

		expect(dbMock.multi).not.toHaveBeenCalled()
	})

	it('should update last activity successfully and return false if session not found', async () => {
		const sessionMetadata = {
			...baseSessionMetadata,
			sessionId: 's1',
			lastActivity: 0
		}
		const spyDeserialize = vi.spyOn(
			repository as unknown as {
				deserialize: (input: string | null) => SessionMetadata | null
			},
			'deserialize'
		)
		spyDeserialize.mockReturnValue(sessionMetadata)

		dbMock.get.mockResolvedValue(JSON.stringify(sessionMetadata))
		multiMock.exec.mockResolvedValue(['OK', 1])

		const result = await repository.updateLastActivity('s1', 3600)
		expect(result).toBe(true)
		expect(multiMock.set).toHaveBeenCalledWith(
			'session:metadata:s1',
			expect.any(String),
			{ EX: 3600 }
		)
		expect(multiMock.expire).toHaveBeenCalledWith('session:context:s1', 3600)

		dbMock.get.mockResolvedValue(null)
		const notFound = await repository.updateLastActivity('s2', 3600)
		expect(notFound).toBe(false)

		spyDeserialize.mockReturnValue(null)
		dbMock.get.mockResolvedValue(JSON.stringify(sessionMetadata))
		const invalidData = await repository.updateLastActivity('s3', 3600)
		expect(invalidData).toBe(false)
	})

	it('should rotate the refresh-token hash and return false if session not found', async () => {
		const sessionMetadata = {
			...baseSessionMetadata,
			sessionId: 's1',
			refreshTokenHash: 'old-hash'
		}
		const spyDeserialize = vi.spyOn(
			repository as unknown as {
				deserialize: (input: string | null) => SessionMetadata | null
			},
			'deserialize'
		)
		spyDeserialize.mockReturnValue(sessionMetadata)

		dbMock.get.mockResolvedValue(JSON.stringify(sessionMetadata))
		multiMock.exec.mockResolvedValue(['OK', 1])

		const result = await repository.updateRefreshTokenHash(
			's1',
			'new-hash',
			3600
		)
		expect(result).toBe(true)

		const writtenMetadata = JSON.parse(multiMock.set.mock.calls[0][1])
		expect(writtenMetadata.refreshTokenHash).toBe('new-hash')
		expect(multiMock.set).toHaveBeenCalledWith(
			'session:metadata:s1',
			expect.any(String),
			{ EX: 3600 }
		)
		expect(multiMock.expire).toHaveBeenCalledWith('session:context:s1', 3600)

		dbMock.get.mockResolvedValue(null)
		const notFound = await repository.updateRefreshTokenHash(
			's2',
			'new-hash',
			3600
		)
		expect(notFound).toBe(false)

		spyDeserialize.mockReturnValue(null)
		dbMock.get.mockResolvedValue(JSON.stringify(sessionMetadata))
		const invalidData = await repository.updateRefreshTokenHash(
			's3',
			'new-hash',
			3600
		)
		expect(invalidData).toBe(false)
	})
})
