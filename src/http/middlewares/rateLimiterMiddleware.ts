import { AppError, HttpStatusCode, TooManyRequestsError } from '@/errors'
import { databaseManager } from '@/infrastructure/databaseManager'
import { NextFunction, Request, Response } from 'express'
import { RateLimiterRedis } from 'rate-limiter-flexible'

/**
 * Rate limiter configuration interface.
 */
export interface RateLimiterConfig {
	/** Number of allowed requests per duration window */
	points: number
	/** Duration of the rate limit window in seconds */
	duration: number
	/** Duration in seconds to block the client if limit is exceeded (0 = no block) */
	blockDuration?: number
}

/**
 * Centralized rate limiter configurations for different endpoint categories.
 *
 * @description
 * Defines the standard rate limiting policies used across the API. Values were
 * calibrated per endpoint sensitivity — do not collapse them into fewer tiers
 * without revisiting the auth brute-force and UX trade-offs:
 * - `authStrict`: credential-creation endpoints (password recovery
 *   request/reset) — 3 requests/min, 5min block
 * - `authLogin`: login endpoint — 5 requests/min, 5min block (slightly looser
 *   to tolerate legitimate retries)
 * - `authVerify`: token-verification endpoints (recovery
 *   verify) — 10 requests/min, 5min block
 * - `public`: public read endpoints — 100 requests per 15 minutes
 * - `private`: authenticated endpoints — 200 requests per 15 minutes
 *
 * @example
 * ```typescript
 * router.post('/login',
 *   rateLimiterMiddleware(RATE_LIMITS.authLogin),
 *   loginHandler
 * )
 * ```
 */
export const RATE_LIMITS = {
	/** Credential-creation endpoints: password recovery request/reset */
	authStrict: {
		points: 3,
		duration: 60,
		blockDuration: 300
	},
	/** Login endpoint — slightly looser to tolerate legitimate retries */
	authLogin: {
		points: 5,
		duration: 60,
		blockDuration: 300
	},
	/** Token-verification endpoints: email verification, password recovery verify */
	authVerify: {
		points: 10,
		duration: 60,
		blockDuration: 300
	},
	/** Public read endpoints */
	public: {
		points: 100,
		duration: 900
	},
	/** Authenticated endpoints */
	private: {
		points: 200,
		duration: 900
	}
} satisfies Record<string, RateLimiterConfig>

/**
 * Creates a rate limiter middleware using Redis as the backing store.
 *
 * @description
 * This middleware protects endpoints from abuse by limiting the number of requests
 * a client can make within a specific time window. It uses Redis for distributed
 * rate limiting across multiple server instances.
 *
 * The middleware identifies clients by:
 * - User ID (if authenticated)
 * - IP address (if not authenticated)
 *
 * When the rate limit is exceeded:
 * 1. Sets the `Retry-After` header indicating when the client can retry
 * 2. Logs the rate limit violation with client identifier
 * 3. Returns a 429 Too Many Requests error
 *
 * @param {RateLimiterConfig} config - Rate limit policy: points per duration
 * window, with an optional block duration when the limit is exceeded
 * (0 = no block). Use the `RATE_LIMITS` presets for standard policies.
 *
 * @returns {Function} Express middleware function
 *
 * @example
 * ```typescript
 * // Using centralized config
 * router.post('/login',
 *   rateLimiterMiddleware(RATE_LIMITS.authLogin),
 *   loginHandler
 * )
 * ```
 *
 * @throws {AppError} If jobMiddleware hasn't been run before this middleware
 * @throws {TooManyRequestsError} When the rate limit is exceeded
 *
 * @see {@link https://github.com/animir/node-rate-limiter-flexible rate-limiter-flexible documentation}
 */
export const rateLimiterMiddleware = (config: RateLimiterConfig) => {
	const { points, duration, blockDuration = 0 } = config

	return async (_req: Request, res: Response, next: NextFunction) => {
		const { job } = res.locals

		if (!job) {
			throw new AppError(
				'RateLimiterMiddleware: `jobMiddleware` must be run before `rateLimiterMiddleware`.',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		const rateLimiter = new RateLimiterRedis({
			storeClient: databaseManager.get('redis'),
			points,
			duration,
			blockDuration,
			keyPrefix: 'rate_limit',
			useRedisPackage: true
		})

		try {
			const jobMeta = job.getMeta()
			const user = job.getPublicUser()
			const identifier = user ? user.id : jobMeta.ip!

			await rateLimiter.consume(identifier, 1)
			next()
		} catch (error: unknown) {
			const rateLimitError = error as { msBeforeNext?: number }
			if (typeof rateLimitError.msBeforeNext === 'number') {
				const jobMeta = job.getMeta()
				const user = job.getPublicUser()
				const identifier = user ? user.id : jobMeta?.ip || 'unknown'
				const retryAfterSeconds = Math.ceil(rateLimitError.msBeforeNext / 1000)

				job.updateMeta({
					rateLimitRetryAfterSeconds: retryAfterSeconds,
					rateLimitIdentifier: identifier,
					rateLimitPoints: points,
					rateLimitDurationSeconds: duration
				})

				res.set('Retry-After', retryAfterSeconds.toString())
			}

			return next(
				new TooManyRequestsError('Too many requests. Please try again later.')
			)
		}
	}
}
