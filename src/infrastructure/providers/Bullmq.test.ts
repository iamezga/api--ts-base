import { Queue, Worker } from 'bullmq'
import { Mock, vi } from 'vitest'
import {
	Bullmq,
	QUEUE_NAMES,
	createBullmqWorker,
	toBullmqJobOptions
} from './Bullmq'
import { createLoggerMock } from '@/test-utils/mocks'

const mockLogger = createLoggerMock()

vi.mock('bullmq', () => ({
	Queue: vi.fn(),
	Worker: vi.fn()
}))

vi.mock('@/services/logger', () => ({
	__esModule: true,
	default: mockLogger
}))

describe('Bullmq', () => {
	let service: Bullmq
	const mockQueues: Record<string, unknown> = {}

	const getPrivateState = (
		instance: Bullmq
	): {
		isConnected: boolean
		queues: Record<string, unknown>
	} =>
		instance as unknown as {
			isConnected: boolean
			queues: Record<string, unknown>
		}

	beforeEach(async () => {
		vi.clearAllMocks()
		for (const key of Object.keys(mockQueues)) {
			delete mockQueues[key]
		}

		;(Queue as unknown as Mock).mockImplementation(function (name) {
			mockQueues[name] = {
				name,
				add: vi.fn().mockResolvedValue(undefined),
				close: vi.fn().mockResolvedValue(undefined),
				waitUntilReady: vi.fn().mockResolvedValue(undefined)
			}
			return mockQueues[name]
		})

		service = new Bullmq(
			{
				host: 'localhost',
				port: 6379,
				password: '',
				db: 0
			},
			mockLogger
		)
	})

	it('should connect and initialize all defined queues', async () => {
		await service.connect()

		for (const name of QUEUE_NAMES) {
			expect(Queue).toHaveBeenCalledWith(
				name,
				expect.objectContaining({
					connection: expect.any(Object)
				})
			)
			expect(mockLogger.info).toHaveBeenCalledWith(
				`Queue "${name}" initialized successfully.`
			)
		}
		expect(getPrivateState(service).isConnected).toBe(true)
	})

	it('should return existing client if already connected', async () => {
		await service.connect()
		await service.connect()
		expect(Queue).toHaveBeenCalledTimes(QUEUE_NAMES.length) // Should not be called again
		expect(mockLogger.info).toHaveBeenCalledWith(
			'BullMQ Queue Manager already initialized.'
		)
	})

	it('should retrieve a specific queue with getQueue', async () => {
		await service.connect()
		const emailQueue = service.getQueue('emails')
		expect(emailQueue).toBeDefined()
		await emailQueue.add(
			'sendEmail',
			{ payloadVersion: 1 },
			{
				delayMs: 1000,
				priority: 5,
				attempts: 3,
				backoff: { type: 'exponential', delayMs: 2000 }
			}
		)
		expect(mockQueues.emails).toHaveProperty('add')
		expect((mockQueues.emails as { add: Mock }).add).toHaveBeenCalledWith(
			'sendEmail',
			{ payloadVersion: 1 },
			{
				delay: 1000,
				priority: 5,
				attempts: 3,
				backoff: { type: 'exponential', delay: 2000 }
			}
		)
	})

	it('should ping a queue through waitUntilReady', async () => {
		await service.connect()
		const emailQueue = service.getQueue('emails')

		await emailQueue.ping()

		expect(
			(mockQueues.emails as { waitUntilReady: Mock }).waitUntilReady
		).toHaveBeenCalled()
	})

	it('should translate provider-neutral dispatch options to BullMQ options', () => {
		expect(
			toBullmqJobOptions({
				delayMs: 500,
				priority: 4,
				attempts: 2,
				backoff: { type: 'fixed', delayMs: 300 }
			})
		).toEqual({
			delay: 500,
			priority: 4,
			attempts: 2,
			backoff: { type: 'fixed', delay: 300 }
		})
	})

	it('should omit undefined dispatch options instead of emitting undefined keys', () => {
		expect(toBullmqJobOptions({ delayMs: 500 })).toEqual({ delay: 500 })
		expect(toBullmqJobOptions({})).toEqual({})
		expect(toBullmqJobOptions(undefined)).toBeUndefined()
	})

	it('should throw an error if getQueue is called for a non-existent queue', () => {
		expect(() => service.getQueue('emails')).toThrow(
			'Queue "emails" not found or not initialized.'
		)
	})

	it('should disconnect and close all queues', async () => {
		await service.connect()
		await service.disconnect()
		for (const name of QUEUE_NAMES) {
			expect((mockQueues[name] as { close: Mock }).close).toHaveBeenCalled()
		}
		expect(getPrivateState(service).isConnected).toBe(false)
		expect(getPrivateState(service).queues).toEqual({})
		expect(mockLogger.info).toHaveBeenCalledWith(
			'BullMQ Queue Manager disconnected.'
		)
	})

	it('should reset internal state for tests', async () => {
		await service.connect()
		service.__resetForTests()
		expect(getPrivateState(service).queues).toEqual({})
		expect(getPrivateState(service).isConnected).toBe(false)
	})

	it('should log and throw if Queue constructor fails', async () => {
		;(Queue as unknown as Mock).mockImplementationOnce(function () {
			throw new Error('constructor-fail')
		})
		const failingService = new Bullmq(
			{
				host: 'localhost',
				port: 6379,
				password: '',
				db: 0
			},
			mockLogger
		)
		await expect(failingService.connect()).rejects.toThrow('constructor-fail')
		expect(mockLogger.error).toHaveBeenCalledWith(
			expect.objectContaining({
				error: expect.any(Error)
			}),
			'Failed to initialize BullMQ Queue Manager'
		)
	})

	it('should create a provider-neutral WorkerPort through createBullmqWorker', async () => {
		const workerMock = {
			name: 'emails',
			close: vi.fn().mockResolvedValue(undefined),
			on: vi.fn()
		}
		;(Worker as unknown as Mock).mockImplementation(function () {
			return workerMock
		})
		const handler = vi.fn().mockResolvedValue(undefined)

		const worker = createBullmqWorker(
			'emails',
			{ host: 'localhost', port: 6379, password: '', db: 0 },
			handler
		)

		expect(worker.name).toBe('emails')
		expect(Worker).toHaveBeenCalledWith(
			'emails',
			expect.any(Function),
			expect.objectContaining({
				concurrency: 5
			})
		)
		await expect(worker.close()).resolves.toBeUndefined()
	})

	it('should adapt BullMQ jobs to WorkerJob and support error subscription', async () => {
		const workerMock = {
			name: 'emails',
			close: vi.fn().mockResolvedValue(undefined),
			on: vi.fn()
		}
		;(Worker as unknown as Mock).mockImplementation(function () {
			return workerMock
		})
		const handler = vi.fn().mockResolvedValue('done')

		const worker = createBullmqWorker(
			'emails',
			{ host: 'localhost', port: 6379, password: '', db: 0 },
			handler
		)

		const processor = (Worker as unknown as Mock).mock.calls.at(
			-1
		)?.[1] as (job: {
			id?: string
			name?: string
			data?: unknown
			attemptsMade?: number
		}) => Promise<unknown>
		const bullmqJob = {
			id: 'job-1',
			name: 'sendEmail',
			data: { userId: 'u1' },
			attemptsMade: 2
		}

		await expect(processor(bullmqJob)).resolves.toBe('done')
		expect(handler).toHaveBeenCalledWith({
			id: 'job-1',
			name: 'sendEmail',
			data: { userId: 'u1' },
			attemptsMade: 2
		})

		const listener = vi.fn()
		expect(worker.on('error', listener)).toBe(worker)
		expect(workerMock.on).toHaveBeenCalledWith('error', listener)
	})
})
