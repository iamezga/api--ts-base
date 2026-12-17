import { ValidationError, ValidationRuleObject } from 'fastest-validator'
import op from 'object-path'
import { ValidationContextInterface } from '../validationService'

type ComparisonOperator =
	| 'eq'
	| 'ne'
	| 'gt'
	| 'lt'
	| 'gte'
	| 'lte'
	| 'equal'
	| 'notEqual'
	| 'greaterThan'
	| 'greaterThanOrEqual'
	| 'lessThan'
	| 'lessThanOrEqual'

interface CompareSchema extends Record<string, unknown> {
	field?: string
	value?: unknown
	comparison?: ComparisonOperator
	strict?: boolean
}

type OrderedComparable = string | number | bigint | Date

const toOrderedComparable = (value: unknown): OrderedComparable => {
	if (
		typeof value === 'string' ||
		typeof value === 'number' ||
		typeof value === 'bigint' ||
		value instanceof Date
	) {
		return value
	}

	return String(value)
}

/**
 * @alias compare
 * @description
 * Custom alias for Fastest Validator that compares a field's value with either a static value
 * or another field in the data object. Supports multiple comparison operators (`eq`, `ne`, `gt`, `lt`, `gte`, `lte`)
 * and optional strict type checking.
 *
 * @param {unknown} value - Value of the field being validated.
 * @param {ValidationError[]} errors - Array to push validation errors.
 * @param {CompareSchema} schema - Validation schema containing:
 *   - `field?: string` - Path to another field in the data object to compare with.
 *   - `value?: unknown` - Static value to compare with.
 *   - `comparison: string` - Comparison operator ('eq', 'ne', 'gt', 'lt', 'gte', 'lte').
 *   - `strict?: boolean` - If true, value and compareTo must have the same primitive type.
 * @param {string} path - Path of the field being validated.
 * @param {Record<string, unknown>} _data - Full object being validated.
 * @param {ValidationContextInterface} context - Context containing metadata such as the validator instance.
 *
 * @returns {unknown} The validated value.
 *
 * @example
 * const schema = {
 *   age: { type: 'compare', comparison: 'gt', field: 'minAge' }
 * }
 * const errors = await validator.validate({ age: 20, minAge: 18 }, schema)
 * // errors === []
 */
export const compare: ValidationRuleObject = {
	type: 'custom',
	async check(
		value: unknown,
		errors: ValidationError[],
		schema: CompareSchema,
		path: string,
		_data: Record<string, unknown>,
		_context: ValidationContextInterface
	) {
		const { field, value: comparisonValue, comparison, strict } = schema

		const hasSamePrimitiveType = (a: unknown, b: unknown): boolean => {
			const isObjectA = a !== null && typeof a === 'object'
			const isObjectB = b !== null && typeof b === 'object'

			if (isObjectA && isObjectB) {
				return Object.getPrototypeOf(a) === Object.getPrototypeOf(b)
			}

			if (!isObjectA && !isObjectB) {
				return typeof a === typeof b
			}

			return false
		}

		const types: Record<
			ComparisonOperator,
			{ label: string; eval: (a: unknown, b: unknown) => boolean }
		> = {
			eq: { label: 'equal to', eval: (a, b) => a == b },
			ne: { label: 'not equal to', eval: (a, b) => a != b },
			gt: {
				label: 'greater than',
				eval: (a, b) => toOrderedComparable(a) > toOrderedComparable(b)
			},
			lt: {
				label: 'less than',
				eval: (a, b) => toOrderedComparable(a) < toOrderedComparable(b)
			},
			gte: {
				label: 'greater than or equal to',
				eval: (a, b) => toOrderedComparable(a) >= toOrderedComparable(b)
			},
			lte: {
				label: 'less than or equal to',
				eval: (a, b) => toOrderedComparable(a) <= toOrderedComparable(b)
			},
			equal: { label: 'equal to', eval: (a, b) => a == b },
			notEqual: { label: 'not equal to', eval: (a, b) => a != b },
			greaterThan: {
				label: 'greater than',
				eval: (a, b) => toOrderedComparable(a) > toOrderedComparable(b)
			},
			greaterThanOrEqual: {
				label: 'greater than or equal to',
				eval: (a, b) => toOrderedComparable(a) >= toOrderedComparable(b)
			},
			lessThan: {
				label: 'less than',
				eval: (a, b) => toOrderedComparable(a) < toOrderedComparable(b)
			},
			lessThanOrEqual: {
				label: 'less than or equal to',
				eval: (a, b) => toOrderedComparable(a) <= toOrderedComparable(b)
			}
		}

		if (!comparison) {
			errors.push({
				type: 'compare',
				field: path,
				message: 'Comparison operator is required.'
			})
			return value
		}

		if (field && !op.has(_data, field)) {
			errors.push({
				type: 'compare',
				field: path,
				message: 'Incorrect field.',
				actual: field
			})
			return value
		}

		if (!(comparison in types)) {
			errors.push({
				type: 'compare',
				field: path,
				message: 'Incorrect comparison type.',
				actual: comparison,
				expected: Object.keys(types)
			})
			return value
		}

		const compareTo =
			field !== undefined ? op.get(_data, field) : comparisonValue

		if (strict && !hasSamePrimitiveType(value, compareTo)) {
			errors.push({
				type: 'compare',
				field: path,
				message: `${path} must be the same type of ${field || 'value'}`,
				actual: value,
				comparedTo: compareTo
			} as ValidationError & { comparedTo: string })
			return value
		}

		if (!types[comparison].eval(value, compareTo)) {
			errors.push({
				type: 'compare',
				message: `${path} must be ${types[comparison].label} ${field || 'value'}.`,
				field: path,
				actual: value,
				comparedTo: compareTo
			} as ValidationError & { comparedTo: unknown })
		}

		return value
	}
}
