import { ValidationRuleObject } from 'fastest-validator'

/**
 * @alias password
 * @description
 * Custom alias for Fastest Validator that validates a password string against specific security criteria.
 * The password must be between 12 and 128 characters long and include at least one uppercase letter,
 * one lowercase letter, one number, and one special character.
 *
 * @example
 * const schema = {
 *   password: { type: 'password' }
 * }
 * const errors = await validator.validate({ password: 'MySecureP@ssw0rd' }, schema)
 * // errors === []
 *
 * @returns {ValidationRuleObject} The validation rule object for password validation.
 */
export const password: ValidationRuleObject = {
	type: 'string',
	empty: false,
	min: 12,
	max: 128,
	pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
	messages: {
		required: 'Password is required',
		string: 'Password must be a string',
		stringEmpty: 'Password cannot be empty',
		stringMin: 'Password must be at least 12 characters long',
		stringMax: 'Password must be at most 128 characters long',
		stringPattern:
			'Password must include at least one uppercase letter, one lowercase letter, one number, and one special character'
	}
}
