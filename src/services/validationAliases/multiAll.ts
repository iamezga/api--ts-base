import { ValidationError, ValidationRuleObject } from 'fastest-validator'
import { ValidationContextInterface } from '../validationService'

interface MultiAllSchema extends Record<string, unknown> {
	rules: ValidationRuleObject[]
}

/**
 * @alias multiAll
 * @description
 * Custom alias that validates a value against multiple rules.
 * Unlike `multi` in Fastest Validator, which passes if at least one rule is valid,
 * `multiAll` requires **all rules** to pass. If at least one rule fails, an error is returned.
 *
 * @example
 * const schema = {
 *   value: { type: 'multiAll', rules: [{ type: 'string' }, { type: 'string', min: 3 }] }
 * }
 * const errors = await validator.validate({ value: 'hello' }, schema)
 * // errors === []
 */
export const multiAll: ValidationRuleObject = {
	type: 'custom',
	async check(
		_value: unknown,
		errors: ValidationError[],
		schema: MultiAllSchema,
		path: string,
		data: Record<string, unknown>,
		context: ValidationContextInterface
	) {
		const { rules } = schema
		const { meta } = context

		const splittedPath = path.split('.')
		const currentPath = splittedPath.length > 1 ? splittedPath.pop() : ''
		for (const rule of rules) {
			const ruleErrors = await meta.validator.validate(
				data,
				{
					$$strict: false,
					[currentPath || path]: rule
				},
				meta
			)
			if (ruleErrors.length) {
				errors.push(...ruleErrors)
			}
		}

		return _value
	}
}
