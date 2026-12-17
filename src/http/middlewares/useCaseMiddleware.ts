import { getContainer } from '@/core/dependencyContainer'
import { useCaseFactory } from '@/core/useCaseFactory'
import { UseCaseDescriptor } from '@/core/registry'
import { AppError, HttpStatusCode } from '@/errors'
import { NextFunction, Request, RequestHandler, Response } from 'express'

/**
 * @function useCaseMiddleware
 * @description A middleware factory that creates a handler to execute a specific use case.
 * It dynamically instantiates the use case using `useCaseFactory`, runs it with the
 * `Job` object from `res.locals`, and stores the result in `res.locals.useCaseResponse`.
 *
 * This middleware is a core part of the request processing pipeline, bridging the HTTP
 * layer with the application's business logic.
 *
 * @param {UseCaseDescriptor} descriptor - The resolved use-case descriptor.
 * @returns {RequestHandler} An Express middleware function.
 */
export const useCaseMiddleware = (
	descriptor: UseCaseDescriptor
): RequestHandler => {
	return async (_req: Request, res: Response, next: NextFunction) => {
		try {
			const { job } = res.locals

			if (!job) {
				return next(
					new AppError(
						'`jobMiddleware` must be run before `useCaseMiddleware`.',
						HttpStatusCode.INTERNAL_SERVER_ERROR
					)
				)
			}

			const useCase = useCaseFactory(descriptor.id)
			const useCaseResponse = await useCase.run(job)

			await getContainer().services.auditService.record(
				`endpoint.${descriptor.id}.success`,
				job,
				'useCase',
				descriptor.id,
				{
					method: job.getMeta()?.method,
					url: job.getMeta()?.url,
					statusCode: 200
				},
				undefined,
				{
					category: 'operational',
					severity: 'info',
					result: {
						status: 'success'
					},
					tags: ['http', 'endpoint']
				}
			)

			res.locals.useCaseResponse = useCaseResponse

			// Exit the current router: `sendJsonMiddleware` lives at the versioned
			// router level, and plain `next()` would keep matching later routes
			// (e.g. `GET /:id` shadowing `GET /types`).
			next('router')
		} catch (error: unknown) {
			return next(error)
		}
	}
}
