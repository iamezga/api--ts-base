import { Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetReadinessCacheForTests, readyHandler } from './ready'

const mocks = vi.hoisted(() => ({
	dbGet: vi.fn(),
	queueGet: vi.fn(),
	configGet: vi.fn(),
	loggerWarn: vi.fn()
}))

vi.mock('@/infrastructure/databaseManager', () => ({
	databaseManager: { get: mocks.dbGet }
}))

vi.mock('@/infrastructure/queueManager', () => ({
	queueManager: { get: mocks.queueGet }
}))

vi.mock('@/services/config', () => ({
	config: { get: mocks.configGet }
}))

vi.mock('@/services/logger', () => ({
	default: {
		info: vi.fn(),
		debug: vi.fn(),
		warn: mocks.loggerWarn,
		error: vi.fn(),
		child: vi.fn().mockReturnThis()
	}
}))

const makeRes = () => {
	const res = {
		status: vi.fn().mockReturnThis(),
		json: vi.fn().mockReturnThis()
	}
	return res as unknown as Response & {
		status: ReturnType<typeof vi.fn>
		json: ReturnType<typeof vi.fn>
	}
}

const healthyClients = {
	postgres: { $queryRaw: vi.fn().mockResolvedValue(1) },
	mongo: { command: vi.fn().mockResolvedValue({ ok: 1 }) },
	redis: { ping: vi.fn().mockResolvedValue('PONG') }
}

const healthyQueue = () => ({
	add: vi.fn(),
	ping: vi.fn().mockResolvedValue(undefined)
})

const mockAllHealthy = () => {
	mocks.configGet.mockImplementation((key: string) => {
		if (key === 'database.providers') return ['postgres', 'mongo', 'redis']
		return undefined
	})
	mocks.dbGet.mockImplementation(
		(provider: string) =>
			healthyClients[provider as keyof typeof healthyClients]
	)
	mocks.queueGet.mockImplementation(() => healthyQueue())
}

describe('readyHandler', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		__resetReadinessCacheForTests()
		mockAllHealthy()
	})

	it('should respond 200 ready when all providers and queues answer', async () => {
		const res = makeRes()

		await readyHandler({} as Request, res)

		expect(res.status).toHaveBeenCalledWith(200)
		expect(res.json).toHaveBeenCalledWith(
			expect.objectContaining({
				status: 'ready',
				checks: {
					'db:postgres': 'ok',
					'db:mongo': 'ok',
					'db:redis': 'ok',
					'queue:emails': 'ok',
					'queue:maintenance': 'ok'
				},
				timestamp: expect.any(String)
			})
		)
	})

	it('should respond 503 unavailable when a database provider fails', async () => {
		healthyClients.redis.ping.mockRejectedValue(new Error('connection refused'))
		const res = makeRes()

		await readyHandler({} as Request, res)

		expect(res.status).toHaveBeenCalledWith(503)
		expect(res.json).toHaveBeenCalledWith(
			expect.objectContaining({
				status: 'unavailable',
				checks: expect.objectContaining({
					'db:redis': 'error',
					'db:postgres': 'ok'
				})
			})
		)
	})

	it('should respond 503 unavailable when a queue backend fails', async () => {
		mocks.queueGet.mockImplementation((name: string) =>
			name === 'emails'
				? {
						add: vi.fn(),
						ping: vi.fn().mockRejectedValue(new Error('redis down'))
					}
				: healthyQueue()
		)
		const res = makeRes()

		await readyHandler({} as Request, res)

		expect(res.status).toHaveBeenCalledWith(503)
		expect(res.json).toHaveBeenCalledWith(
			expect.objectContaining({
				checks: expect.objectContaining({
					'queue:emails': 'error',
					'queue:maintenance': 'ok'
				})
			})
		)
	})

	it('should report error when a provider is configured but not initialized', async () => {
		mocks.dbGet.mockImplementation((provider: string) => {
			if (provider === 'mongo')
				throw new Error('Provider "mongo" not initialized.')
			return healthyClients[provider as keyof typeof healthyClients]
		})
		const res = makeRes()

		await readyHandler({} as Request, res)

		expect(res.status).toHaveBeenCalledWith(503)
		expect(res.json).toHaveBeenCalledWith(
			expect.objectContaining({
				checks: expect.objectContaining({ 'db:mongo': 'error' })
			})
		)
	})

	it('should report error when queueManager has not initialized queues', async () => {
		mocks.queueGet.mockImplementation(() => {
			throw new Error('Queue "emails" not found.')
		})
		const res = makeRes()

		await readyHandler({} as Request, res)

		expect(res.status).toHaveBeenCalledWith(503)
	})

	it('should cache the report and not re-run checks within the TTL', async () => {
		const res1 = makeRes()
		const res2 = makeRes()

		await readyHandler({} as Request, res1)
		await readyHandler({} as Request, res2)

		const firstCallCount = mocks.dbGet.mock.calls.length
		expect(firstCallCount).toBeGreaterThan(0)
		expect(mocks.dbGet.mock.calls.length).toBe(firstCallCount)
	})

	it('should mark a check as error when it exceeds the probe timeout', async () => {
		vi.useFakeTimers()
		try {
			mocks.queueGet.mockImplementation((name: string) =>
				name === 'emails'
					? {
							add: vi.fn(),
							ping: vi.fn().mockReturnValue(new Promise(() => {}))
						}
					: healthyQueue()
			)
			const res = makeRes()

			const pending = readyHandler({} as Request, res)
			await vi.advanceTimersByTimeAsync(2100)
			await pending

			expect(res.status).toHaveBeenCalledWith(503)
			expect(res.json).toHaveBeenCalledWith(
				expect.objectContaining({
					checks: expect.objectContaining({ 'queue:emails': 'error' })
				})
			)
		} finally {
			vi.useRealTimers()
		}
	})

	it('should only check queues when database.providers is unset', async () => {
		mocks.configGet.mockReturnValue(undefined)
		const res = makeRes()

		await readyHandler({} as Request, res)

		expect(res.status).toHaveBeenCalledWith(200)
		expect(res.json).toHaveBeenCalledWith(
			expect.objectContaining({
				checks: {
					'queue:emails': 'ok',
					'queue:maintenance': 'ok'
				}
			})
		)
		expect(mocks.dbGet).not.toHaveBeenCalled()
	})

	it('should not leak error details in the response body', async () => {
		healthyClients.postgres.$queryRaw.mockRejectedValue(
			new Error(
				'postgres://user:secret@internal-host:5432/db connection refused'
			)
		)
		const res = makeRes()

		await readyHandler({} as Request, res)

		const body = res.json.mock.calls[0][0]
		expect(JSON.stringify(body)).not.toContain('secret@internal-host')
		expect(body.checks['db:postgres']).toBe('error')
	})
})
