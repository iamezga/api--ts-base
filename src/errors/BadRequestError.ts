import { ValidationError } from 'fastest-validator'
import { AppError } from './AppError'
import { HttpStatusCode } from './httpStatusCode'

/**
 * @class BadRequestError
 * @extends AppError
 * @description Represents a client error due to invalid input or malformed request data.
 * This error is thrown when request validation fails or when the client provides
 * invalid data that cannot be processed.
 *
 * HTTP Status Code: 400 (Bad Request)
 *
 * Use cases:
 * - Validation errors (missing required fields, invalid formats)
 * - Malformed request body
 * - Invalid parameter values
 * - Business rule violations at the input level
 *
 * @example
 * ```typescript
 * const errors = [{ field: 'email', message: 'Invalid email format' }]
 * throw new BadRequestError('Validation failed', errors)
 * ```
 */
export class BadRequestError extends AppError {
	constructor(message: string, errors?: ValidationError[]) {
		super(message, HttpStatusCode.BAD_REQUEST, errors)
	}
}
