import { UnauthorizedError } from '@/errors'
import { NextFunction, Request, Response } from 'express'
import { Logger } from 'pino'

/**
 * Middleware that enriches the job's logger with authenticated user details.
 * It's executed after `authMiddleware` to ensure user data is available.
 */
export const authLoggerMiddleware = (
	_req: Request,
	res: Response,
	next: NextFunction
) => {
	try {
		const { job } = res.locals
		if (!job) {
			throw new UnauthorizedError('Authentication failed: missing job object.')
		}

		const user = job.getUser()
		if (!user) {
			throw new UnauthorizedError('Authentication failed: user data missing.')
		}

		const jobLoggerWithAuth = (job.logger as Logger).child({
			userId: user.id,
			membershipId: user.membership?.id,
			organizationId: user.membership?.organization.id,
			userRole: user.membership?.role.id
		})

		job.logger = jobLoggerWithAuth

		next()
	} catch (error: unknown) {
		next(error)
	}
}
