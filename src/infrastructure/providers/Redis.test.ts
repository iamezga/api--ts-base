import { createClient } from 'redis'
import { Mock, vi } from 'vitest'
import { Redis } from './Redis'
import { createLoggerMock } from '@/test-utils/mocks'

vi.mock('redis', () => ({
	createClient: vi.fn()
}))

const mockLogger = createLoggerMock()

vi.mock('@/services/logger', () => ({
	__esModule: true,
	default: mockLogger
}))

describe('Redis', () => {
	let service: Redis
	type MockClient = {
		connect: Mock
		quit: Mock
		on: Mock
		isReady: boolean
	}
	let mockClient: MockClient
	type EventCall = [string, (...args: unknown[]) => unknown]

	const getPrivateClient = (instance: Redis): unknown =>
		(instance as unknown as { client: unknown }).client

	beforeEach(() => {
		vi.clearAllMocks()

		mockClient = {
			connect: vi.fn(),
			quit: vi.fn(),
			on: vi.fn(),
			isReady: true
		}
		;(createClient as Mock).mockReturnValue(mockClient)

		service = new Redis(
			{
				host: 'localhost',
				port: 6379,
				db: 0,
				password: ''
			},
			mockLogger
		)
	})

	it('should return existing client if already connected', async () => {
		const first = await service.connect()
		const second = await service.connect()
		expect(first).toBe(second)
		expect(mockLogger.info).toHaveBeenCalledWith(
			'Redis client already connected.'
		)
	})

	it('should connect successfully and register events', async () => {
		mockClient.isReady = false
		await service.connect()

		expect(createClient).toHaveBeenCalledWith({
			url: 'redis://localhost:6379/0',
			password: undefined,
			socket: expect.objectContaining({
				reconnectStrategy: expect.any(Function)
			})
		})

		expect(mockClient.connect).toHaveBeenCalled()

		const calls = mockClient.on.mock.calls
		expect((calls as EventCall[]).some(c => c[0] === 'error')).toBe(true)
		expect((calls as EventCall[]).some(c => c[0] === 'connect')).toBe(true)
		expect((calls as EventCall[]).some(c => c[0] === 'reconnecting')).toBe(true)
		expect((calls as EventCall[]).some(c => c[0] === 'end')).toBe(true)

		expect(mockLogger.info).toHaveBeenCalledWith(
			'Redis connected successfully.'
		)
	})

	it('should log redis events correctly', async () => {
		await service.connect()
		const eventCalls = mockClient.on.mock.calls as EventCall[]

		const errorHandler = eventCalls.find(c => c[0] === 'error')![1]
		const connectHandler = eventCalls.find(c => c[0] === 'connect')![1]
		const reconnectHandler = eventCalls.find(c => c[0] === 'reconnecting')![1]
		const endHandler = eventCalls.find(c => c[0] === 'end')![1]

		const err = new Error('redis-error')
		errorHandler(err)
		connectHandler()
		reconnectHandler()
		endHandler()

		expect(mockLogger.error).toHaveBeenCalledWith('Redis Client Error', err)
		expect(mockLogger.info).toHaveBeenCalledWith('Redis Client Connected')
		expect(mockLogger.warn).toHaveBeenCalledWith('Redis Client Reconnecting...')
		expect(mockLogger.warn).toHaveBeenCalledWith(
			'Redis Client Connection Ended'
		)
	})

	it('should log and throw if connect fails', async () => {
		mockClient.connect.mockRejectedValueOnce(new Error('fail'))
		await expect(service.connect()).rejects.toThrow('fail')
		expect(mockLogger.error).toHaveBeenCalledWith(
			expect.objectContaining({
				error: expect.any(Error)
			}),
			'Failed to connect Redis'
		)
	})

	it('should disconnect only if client is connected and ready', async () => {
		await service.connect()
		await service.disconnect()

		expect(mockClient.quit).toHaveBeenCalled()
		expect(getPrivateClient(service)).toBeNull()
		expect(mockLogger.info).toHaveBeenCalledWith('Redis disconnected.')

		// Should do nothing if client is null
		await service.disconnect()
		expect(mockLogger.info).toHaveBeenCalledTimes(2) // only previous call
	})

	it('should reset internal state for tests', async () => {
		await service.connect()
		service.__resetForTests()
		expect(getPrivateClient(service)).toBeNull()
	})

	it('should apply reconnectStrategy correctly', async () => {
		await service.connect()
		const options = (createClient as Mock).mock.calls[0][0]
		const strategy = options.socket.reconnectStrategy

		// retries < 5
		expect(strategy(3)).toBe(300)

		// retries >= 5
		const result = strategy(5)
		expect(result).toBeInstanceOf(Error)
		expect(result.message).toBe('Max reconnection attempts reached')
	})
})
