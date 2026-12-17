import { TooManyRequestsError } from '@/errors'
import { databaseManager } from '@/infrastructure/databaseManager'
import { NextFunction, Request, Response } from 'express'
import { Mock, vi } from 'vitest'
import { RATE_LIMITS, rateLimiterMiddleware } from './rateLimiterMiddleware'

let consumeMock: Mock

// Mock de RateLimiterRedis
vi.mock('rate-limiter-flexible', () => {
	class RateLimiterRedisMock {
		consume(...args: unknown[]) {
			return (consumeMock as unknown as (...input: unknown[]) => unknown)(
				...args
			)
		}
	}

	return {
		RateLimiterRedis: RateLimiterRedisMock
	}
})

// Mock de databaseManager
vi.mock('@/infrastructure/databaseManager', () => ({
	databaseManager: {
		get: vi.fn()
	}
}))

// Helper to create req/res/next
const makeReqResNext = (withJob = true, withUser = true) => {
	const req = {} as Request
	const job = {
		setUser: vi.fn(),
		updateMeta: vi.fn(),
		getPublicUser: vi.fn<() => { id: string } | undefined>(() => undefined),
		getMeta: vi.fn(),
		setData: vi.fn(),
		setRecaptchaResponse: vi.fn(),
		getUser: vi.fn(),
		getId: vi.fn().mockReturnValue('job-1'),
		getData: vi.fn().mockReturnValue({})
	}

	if (withUser) {
		job.getPublicUser.mockReturnValue({ id: 'user-123' })
	}

	job.getMeta = vi.fn(() => ({
		ip: '127.0.0.1',
		timestamp: Date.now(),
		method: 'GET',
		url: '/test'
	}))

	const res = {
		locals: withJob ? { job } : {},
		set: vi.fn()
	} as unknown as Response

	const next = vi.fn() as NextFunction

	return { req, res, next, job }
}

describe('RATE_LIMITS configuration', () => {
	it('should export auth rate limit configs', () => {
		expect(RATE_LIMITS.authStrict).toEqual({
			points: 3,
			duration: 60,
			blockDuration: 300
		})
		expect(RATE_LIMITS.authLogin).toEqual({
			points: 5,
			duration: 60,
			blockDuration: 300
		})
		expect(RATE_LIMITS.authVerify).toEqual({
			points: 10,
			duration: 60,
			blockDuration: 300
		})
	})

	it('should export public and private rate limit configs', () => {
		expect(RATE_LIMITS.public).toEqual({
			points: 100,
			duration: 900
		})
		expect(RATE_LIMITS.private).toEqual({
			points: 200,
			duration: 900
		})
	})
})

describe('rateLimiterMiddleware', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		consumeMock = vi.fn()
		;(databaseManager.get as ReturnType<typeof vi.fn>).mockReturnValue({}) // fake redis client
	})

	it('should allow request when under rate limit (with user)', async () => {
		const middleware = rateLimiterMiddleware({ points: 5, duration: 10 })
		const { req, res, next } = makeReqResNext(true, true)

		consumeMock.mockResolvedValueOnce(true)

		await middleware(req, res, next)

		expect(consumeMock).toHaveBeenCalledWith('user-123', 1)
		expect(next).toHaveBeenCalledWith()
	})

	it('should allow request when under rate limit (with IP)', async () => {
		const middleware = rateLimiterMiddleware({ points: 5, duration: 10 })
		const { req, res, next, job } = makeReqResNext(true, false)

		job.getPublicUser = vi.fn(() => undefined)
		consumeMock.mockResolvedValueOnce(true)

		await middleware(req, res, next)

		expect(consumeMock).toHaveBeenCalledWith('127.0.0.1', 1)
		expect(next).toHaveBeenCalledWith()
	})

	it('should set Retry-After and throw TooManyRequestsError when rate limit exceeded (with user)', async () => {
		const middleware = rateLimiterMiddleware({ points: 5, duration: 10 })
		const { req, res, next } = makeReqResNext(true, true)

		consumeMock.mockRejectedValueOnce({ msBeforeNext: 5000 })

		await middleware(req, res, next)

		expect(res.set).toHaveBeenCalledWith('Retry-After', '5')
		expect(next).toHaveBeenCalledWith(expect.any(TooManyRequestsError))
	})

	it('should set Retry-After and throw TooManyRequestsError when rate limit exceeded (with IP)', async () => {
		const middleware = rateLimiterMiddleware({ points: 3, duration: 60 })
		const { req, res, next, job } = makeReqResNext(true, false)

		job.getPublicUser = vi.fn(() => undefined)
		consumeMock.mockRejectedValueOnce({ msBeforeNext: 10000 })

		await middleware(req, res, next)

		expect(res.set).toHaveBeenCalledWith('Retry-After', '10')
		expect(next).toHaveBeenCalledWith(expect.any(TooManyRequestsError))
	})

	it('should use "unknown" as identifier when rate limit exceeded without user and without IP', async () => {
		const middleware = rateLimiterMiddleware({ points: 3, duration: 60 })
		const { req, res, next, job } = makeReqResNext(true, false)

		job.getPublicUser = vi.fn(() => undefined)
		job.getMeta = vi.fn(() => ({
			ip: undefined,
			timestamp: Date.now(),
			method: 'GET',
			url: '/test'
		}))
		consumeMock.mockRejectedValueOnce({ msBeforeNext: 10000 })

		await middleware(req, res, next)

		expect(res.set).toHaveBeenCalledWith('Retry-After', '10')
		expect(next).toHaveBeenCalledWith(expect.any(TooManyRequestsError))
	})

	it('should throw TooManyRequestsError without Retry-After if error has no msBeforeNext', async () => {
		const middleware = rateLimiterMiddleware({ points: 5, duration: 10 })
		const { req, res, next } = makeReqResNext(true, true)

		consumeMock.mockRejectedValueOnce(new Error('Other error'))

		await middleware(req, res, next)

		expect(res.set).not.toHaveBeenCalled()
		expect(next).toHaveBeenCalledWith(expect.any(TooManyRequestsError))
	})

	it('should throw error if job is missing', async () => {
		const middleware = rateLimiterMiddleware({ points: 5, duration: 10 })
		const { req, res, next } = makeReqResNext(false)

		await expect(middleware(req, res, next)).rejects.toThrow(
			'RateLimiterMiddleware: `jobMiddleware` must be run before `rateLimiterMiddleware`.'
		)
	})

	it('should use default blockDuration of 0 when not provided', async () => {
		const middleware = rateLimiterMiddleware({ points: 5, duration: 10 })
		const { req, res, next } = makeReqResNext(true, true)

		consumeMock.mockResolvedValueOnce(true)

		await middleware(req, res, next)

		expect(next).toHaveBeenCalledWith()
	})
})
