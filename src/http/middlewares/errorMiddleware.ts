import { getContainer } from '@/core/dependencyContainer'
import {
	AppError,
	BadRequestError,
	ForbiddenError,
	HttpStatusCode,
	UnauthorizedError
} from '@/errors'
import { TooManyRequestsError } from '@/errors/TooManyRequestsError'
import { config } from '@/services/config'
import logger from '@/services/logger'
import { buildClearedRefreshCookie } from '@/utils/refreshToken'
import * as Sentry from '@sentry/node'
import { NextFunction, Request, Response } from 'express'
import { ValidationError } from 'fastest-validator'
import { randomUUID } from 'node:crypto'
import { Logger } from 'pino'

type HandledError = AppError | Error

/**
 * @function errorMiddleware
 * @description A global Express error handling middleware. It intercepts all errors thrown
 * in the application, standardizes the response format, logs the error, and reports
 * to external services like Sentry.
 *
 * Responsibilities:
 * - Differentiates between operational errors (e.g., BadRequestError) and unexpected programming errors.
 * - Generates a unique `errorId` for traceability.
 * - Logs operational errors as warnings and programming errors as errors, using the job-specific logger if available.
 * - Sends a consistent JSON error response to the client. The level of detail (e.g., stack trace) depends on the environment.
 * - Reports 500-level errors to Sentry (if configured).
 * - Marks the associated `Job` as failed.
 *
 * @param {HandledError} err - The error object. Can be a custom HTTP error or a generic Error.
 * @param {Request} _req - The Express request object (unused).
 * @param {Response} res - The Express response object.
 * @param {NextFunction} _next - The Express next function (unused).
 */
export const errorMiddleware = async (
	err: HandledError,
	_req: Request,
	res: Response,
	_next: NextFunction
) => {
	const { job } = res.locals
	const errorId = randomUUID()

	let statusCode: HttpStatusCode = HttpStatusCode.INTERNAL_SERVER_ERROR
	let message = 'An unexpected error has occurred.'
	let errorName: string
	let errors: ValidationError[] = []
	let stack: string | undefined
	if (err instanceof AppError) {
		statusCode = err.statusCode
		message = err.message
		errorName = err.name
		if (err instanceof BadRequestError && err.errors) {
			errors = err.errors
		}
	} else {
		errorName = 'InternalServerError'
		if (config.get('env') !== 'production') {
			message = err.message || message
			stack = err.stack
		}

		if (config.get('sentry.dsn')) {
			Sentry.withScope(scope => {
				scope.setTag('errorId', errorId)
				if (job) {
					scope.setTag('job.id', job.getId())
					const publicUser = job.getPublicUser()
					scope.setUser(
						publicUser ? { id: publicUser.id, email: publicUser.email } : null
					)
					scope.setExtra('job.meta', job.getMeta())
					scope.setExtra('job.data', job.getData())
				}
				Sentry.captureException(err)
			})
		}
	}

	const logInstance: Logger = job?.logger || logger

	const logData = {
		errorId,
		jobId: job?.getId(),
		user: job?.getPublicUser(),
		message: err.message,
		stack: err.stack,
		meta: job?.getMeta()
	}

	if (statusCode >= 500) {
		logInstance.error(logData, err.message || message)
	} else {
		logInstance.warn(logData, message)
	}

	if (job) {
		let action: `${string}.${string}` | undefined
		let resultStatus: 'denied' | 'failed' | undefined
		let severity: 'warning' | 'critical' = 'warning'

		if (err instanceof ForbiddenError) {
			action = 'security.forbidden_access'
			resultStatus = 'denied'
		} else if (err instanceof UnauthorizedError) {
			action = 'security.unauthorized_access'
			resultStatus = 'denied'
		} else if (err instanceof TooManyRequestsError) {
			action = 'security.rate_limit.triggered'
			resultStatus = 'denied'
		} else if (statusCode >= 500) {
			action = 'endpoint.execution.failed'
			resultStatus = 'failed'
			severity = 'critical'
		}

		if (action && resultStatus) {
			await getContainer().services.auditService.record(
				action,
				job,
				'endpoint',
				job.getMeta()?.url || 'unknown',
				{
					statusCode,
					errorId,
					errorName,
					method: job.getMeta()?.method,
					ip: job.getMeta()?.ip,
					rateLimitRetryAfterSeconds: job.getMeta()?.rateLimitRetryAfterSeconds,
					rateLimitIdentifier: job.getMeta()?.rateLimitIdentifier
				},
				undefined,
				{
					category: 'security',
					severity,
					result: {
						status: resultStatus,
						errorCode: errorName,
						message
					},
					tags: ['http', 'error-middleware']
				}
			)
		}
	}

	job?.markFailed(errorId, err)

	// A failed refresh means the presented refresh cookie is dead (expired,
	// revoked or orphaned). Expire it so the browser stops sending it.
	const requestUrl = job?.getMeta()?.url
	if (
		err instanceof UnauthorizedError &&
		typeof requestUrl === 'string' &&
		requestUrl.endsWith('/auth/refresh')
	) {
		const clearedCookie = buildClearedRefreshCookie()
		res.cookie(clearedCookie.name, clearedCookie.value, clearedCookie.options!)
	}

	res.status(statusCode).json({
		status: 'error',
		code: statusCode,
		name: errorName,
		message,
		errorId,
		...(errors?.length && { errors }),
		...(config.get('env') !== 'production' && stack && { stack })
	})
}
