import { getContainer } from '@/core/dependencyContainer'
import { UseCaseDescriptor } from '@/core/registry'
import {
	AppError,
	BadRequestError,
	HttpStatusCode,
	UnauthorizedError
} from '@/errors'
import { validator } from '@/services/validationService'
import { NextFunction, Request, Response } from 'express'

/**
 * Validates the job's `user`, `attempts`, `data` and `recaptchaResponse`
 * against the use case's registered rules, throwing on the first failure.
 */
export const validationMiddleware = (descriptor: UseCaseDescriptor) => {
	return async (_req: Request, res: Response, next: NextFunction) => {
		try {
			const { job } = res.locals
			if (!job) {
				throw new AppError(
					'ValidationMiddleware: `jobMiddleware` must be run before `validationMiddleware`.',
					HttpStatusCode.INTERNAL_SERVER_ERROR
				)
			}

			const extendedMeta = {
				job,
				container: getContainer()
			}

			const useCaseRules = descriptor.rules

			if (useCaseRules.user) {
				const userErrors = await validator.validate(
					job.getUser() || {},
					useCaseRules.user,
					extendedMeta
				)
				if (userErrors.length) {
					throw new UnauthorizedError('User Validation failed.')
				}
			}

			if (useCaseRules.attempts) {
				const attemptsErrors = await validator.validate(
					{ attempts: job.getAttempts() },
					useCaseRules.attempts,
					extendedMeta
				)
				if (attemptsErrors.length) {
					throw new BadRequestError(
						'Attempts Validation failed.',
						attemptsErrors
					)
				}
			}

			if (useCaseRules.data) {
				const data = job.getData()
				const dataErrors = await validator.validate(
					data,
					useCaseRules.data,
					extendedMeta
				)
				if (dataErrors.length) {
					throw new BadRequestError('Data Validation failed.', dataErrors)
				}
				job.setData(data) // Set the (potentially) transformed data back to the job
			}

			if (useCaseRules.recaptchaResponse) {
				const recaptchaErrors = await validator.validate(
					{ recaptchaResponse: job.getRecaptchaResponse() || '' },
					useCaseRules.recaptchaResponse,
					extendedMeta
				)
				if (recaptchaErrors.length) {
					throw new BadRequestError(
						'Recaptcha Validation failed.',
						recaptchaErrors
					)
				}
			}

			return next()
		} catch (error: unknown) {
			next(error)
		}
	}
}
