import { getContainer } from '@/core/dependencyContainer'
import { UseCaseDescriptor } from '@/core/registry'
import { AppError, HttpStatusCode, UnauthorizedError } from '@/errors'
import { validator } from '@/services/validationService'
import { NextFunction, Request, RequestHandler, Response } from 'express'

/**
 * @description
 * Middleware that dynamically validates user permissions for a use case.
 * It ensures that the user has the necessary permissions and that the use case
 * is correctly configured to handle permission validation.
 *
 * @param descriptor - Registered use-case descriptor resolved by stable semantic ID.
 * @returns {Function} An Express middleware function.
 */
export const permissionMiddleware = (
	descriptor: UseCaseDescriptor
): RequestHandler => {
	return async (_req: Request, res: Response, next: NextFunction) => {
		try {
			const { job } = res.locals

			if (!job) {
				throw new AppError(
					`Permission Middleware Error: Job object not found for use case ${descriptor.id}`,
					HttpStatusCode.INTERNAL_SERVER_ERROR
				)
			}

			// Public use cases must not be guarded by permissionMiddleware.
			if (!descriptor.permission) {
				throw new AppError(
					`Permission Middleware Error: Use Case "${descriptor.id}" is public (has no permission property). Remove permissionMiddleware from this route, or add a permission property to the use case.`,
					HttpStatusCode.INTERNAL_SERVER_ERROR
				)
			}

			// Startup validation guarantees this exists; the check is defensive.
			if (
				typeof descriptor.handler.getPermissionValidationData !== 'function'
			) {
				throw new AppError(
					`Permission Middleware Error: Use Case "${descriptor.id}" has permission="${
						descriptor.permission
					}" but is missing getPermissionValidationData() method. This should have been caught at startup.`,
					HttpStatusCode.INTERNAL_SERVER_ERROR
				)
			}

			const { schema, data } =
				await descriptor.handler.getPermissionValidationData(
					job,
					getContainer()
				)

			const errors = await validator.validate(data, schema, {
				job,
				container: getContainer()
			})
			if (errors.length > 0) {
				throw new UnauthorizedError(
					`Authorization failed: you don't have permissions for this action.`
				)
			}

			return next()
		} catch (error: unknown) {
			next(error)
		}
	}
}
