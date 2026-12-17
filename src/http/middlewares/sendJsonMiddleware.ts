import { NextFunction, Request, Response } from 'express'

/**
 * Middleware responsible for formatting and sending the final response to the client.
 */
export const sendJsonMiddleware = (
	_req: Request,
	res: Response,
	next: NextFunction
) => {
	const { job, useCaseResponse } = res.locals

	if (useCaseResponse) {
		useCaseResponse.cookies?.forEach(cookie => {
			res.cookie(cookie.name, cookie.value, cookie.options ?? {})
		})
		return res.status(200).json({
			jobId: job.getId(),
			data: useCaseResponse!.data,
			metadata: useCaseResponse!.metadata
		})
	}
	next()
}
