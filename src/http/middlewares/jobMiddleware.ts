import { AppError, HttpStatusCode } from '@/errors'
import { Job } from '@/lib/Job'
import logger from '@/services/logger'
import { NextFunction, Request, Response } from 'express'

/**
 * Middleware to create and initialize the Job instance.
 * It reads the consolidated request data from `req.requestData`
 * and populates a new Job instance, which is then attached to `res.locals`.
 */
export const jobMiddleware = (
	req: Request,
	res: Response,
	next: NextFunction
) => {
	if (!req.requestData) {
		return next(
			new AppError(
				'`requestDataMiddleware` must be run before `jobMiddleware`.',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		)
	}

	const { id, attempts, meta } = req.requestData

	const jobLogger = logger.child({
		jobId: id,
		attempts,
		meta: {
			ip: meta.ip,
			url: meta.url
		}
	})

	const job = new Job({
		id,
		attempts,
		meta,
		logger: jobLogger
	})

	res.locals.job = job

	res.set({
		'x-job-id': job.getId(),
		'x-job-attempts': job.getAttempts(),
		'x-job-progress': job.getProgress()
	})

	return next()
}
