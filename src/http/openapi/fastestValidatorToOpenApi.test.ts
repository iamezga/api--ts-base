import { describe, expect, it } from 'vitest'
import {
	ruleToJsonSchema,
	validationSchemaToJsonSchema,
	validationSchemaToParameters
} from './fastestValidatorToOpenApi'

describe('ruleToJsonSchema', () => {
	it('maps a string rule with constraints', () => {
		const schema = ruleToJsonSchema({
			type: 'string',
			min: 2,
			max: 50,
			pattern: /^[a-z]+$/,
			trim: true
		})
		expect(schema).toMatchObject({
			type: 'string',
			minLength: 2,
			maxLength: 50,
			pattern: '^[a-z]+$'
		})
	})

	it('maps email and uuid formats', () => {
		expect(ruleToJsonSchema({ type: 'email' })).toMatchObject({
			type: 'string',
			format: 'email'
		})
		expect(ruleToJsonSchema({ type: 'uuid' })).toMatchObject({
			type: 'string',
			format: 'uuid'
		})
	})

	it('maps the password alias to a writeOnly string', () => {
		const schema = ruleToJsonSchema({ type: 'password' })
		expect(schema).toMatchObject({
			type: 'string',
			writeOnly: true,
			minLength: 12,
			maxLength: 128
		})
	})

	it('maps number rules with integer and min/max', () => {
		expect(
			ruleToJsonSchema({ type: 'number', integer: true, min: 1, max: 100 })
		).toMatchObject({
			type: 'integer',
			minimum: 1,
			maximum: 100
		})
	})

	it('maps enum rules', () => {
		const schema = ruleToJsonSchema({
			type: 'enum',
			values: ['asc', 'desc']
		})
		expect(schema).toMatchObject({
			type: 'string',
			enum: ['asc', 'desc']
		})
	})

	it('maps array rules with items', () => {
		const schema = ruleToJsonSchema({
			type: 'array',
			items: { type: 'string' }
		})
		expect(schema).toMatchObject({
			type: 'array',
			items: { type: 'string' }
		})
	})

	it('wraps nullable rules in anyOf', () => {
		const schema = ruleToJsonSchema({
			type: 'string',
			nullable: true
		})
		expect(schema.anyOf).toHaveLength(2)
		expect(schema.anyOf).toContainEqual({ type: 'null' })
	})

	it('maps union rules to anyOf', () => {
		const schema = ruleToJsonSchema([{ type: 'string' }, { type: 'number' }])
		expect(schema.anyOf).toHaveLength(2)
	})

	it('returns an empty schema for unknown custom types', () => {
		expect(ruleToJsonSchema({ type: 'compare' })).toEqual({})
	})

	it('accepts a RegExp pattern', () => {
		const schema = ruleToJsonSchema({
			type: 'string',
			pattern: /\d+/
		})
		expect(schema.pattern).toBe('\\d+')
	})

	it('accepts a string pattern', () => {
		const schema = ruleToJsonSchema({
			type: 'string',
			pattern: '^[a-z]+$'
		})
		expect(schema.pattern).toBe('^[a-z]+$')
	})

	it('maps the length constraint to minLength and maxLength', () => {
		const schema = ruleToJsonSchema({ type: 'string', length: 5 })
		expect(schema).toMatchObject({ minLength: 5, maxLength: 5 })
	})

	it('maps array min and max to minItems and maxItems', () => {
		const schema = ruleToJsonSchema({
			type: 'array',
			min: 1,
			max: 10,
			items: { type: 'string' }
		})
		expect(schema).toMatchObject({ minItems: 1, maxItems: 10 })
	})

	it('maps string shorthand rules', () => {
		expect(ruleToJsonSchema('email')).toEqual({
			type: 'string',
			format: 'email'
		})
		expect(ruleToJsonSchema('string')).toEqual({ type: 'string' })
	})

	it('maps the password alias shorthand', () => {
		const schema = ruleToJsonSchema('password')
		expect(schema).toMatchObject({ type: 'string', writeOnly: true })
	})

	it('falls back to object for unknown string shorthand types', () => {
		expect(ruleToJsonSchema('compare')).toEqual({ type: 'object' })
	})

	it('returns an empty schema for non-object non-string rules', () => {
		expect(ruleToJsonSchema(42 as never)).toEqual({})
		expect(ruleToJsonSchema(null as never)).toEqual({})
	})

	it('defaults the type to any when rule.type is not a string', () => {
		const schema = ruleToJsonSchema({ type: 42 } as never)
		expect(schema).toEqual({ type: 'object' })
	})

	it('maps custom validators to a permissive object schema', () => {
		expect(ruleToJsonSchema({ type: 'custom' })).toEqual({ type: 'object' })
	})

	it('maps tuple items to prefixItems', () => {
		const schema = ruleToJsonSchema({
			type: 'array',
			items: [{ type: 'string' }, { type: 'number' }]
		})
		expect(schema.prefixItems).toEqual([{ type: 'string' }, { type: 'number' }])
	})

	it('maps nested object properties', () => {
		const schema = ruleToJsonSchema({
			type: 'object',
			properties: {
				name: { type: 'string' },
				age: { type: 'number', optional: true }
			}
		})
		expect(schema.properties).toMatchObject({
			name: { type: 'string' },
			age: { type: 'number' }
		})
		expect(schema.required).toEqual(['name'])
	})

	it('maps nested object props', () => {
		const schema = ruleToJsonSchema({
			type: 'object',
			props: {
				name: { type: 'string' }
			}
		})
		expect(schema.properties).toMatchObject({
			name: { type: 'string' }
		})
	})

	it('infers the schema type from the first enum value', () => {
		expect(ruleToJsonSchema({ type: 'enum', values: [1, 2, 3] })).toMatchObject(
			{ type: 'integer', enum: [1, 2, 3] }
		)
		expect(
			ruleToJsonSchema({ type: 'enum', values: [1.5, 2.5] })
		).toMatchObject({ type: 'number' })
		expect(
			ruleToJsonSchema({ type: 'enum', values: [true, false] })
		).toMatchObject({ type: 'boolean' })
	})

	it('filters non-primitive enum values', () => {
		const schema = ruleToJsonSchema({
			type: 'enum',
			values: ['a', { nested: true }, 1] as never
		})
		expect(schema.enum).toEqual(['a', 1])
	})

	it('keeps the default string type when all enum values are objects', () => {
		const schema = ruleToJsonSchema({
			type: 'enum',
			values: [{ a: 1 }, { b: 2 }] as never
		})
		expect(schema.enum).toEqual([])
		expect(schema.type).toBe('string')
	})

	it('applies default values for primitives only', () => {
		expect(ruleToJsonSchema({ type: 'string', default: 'x' }).default).toBe('x')
		expect(ruleToJsonSchema({ type: 'number', default: 42 }).default).toBe(42)
		expect(
			ruleToJsonSchema({ type: 'string', default: { a: 1 } } as never)
		).not.toHaveProperty('default')
		expect(
			ruleToJsonSchema({ type: 'string', default: null }).default
		).toBeUndefined()
	})
})

describe('validationSchemaToJsonSchema', () => {
	it('builds an object schema with required fields', () => {
		const { schema, required } = validationSchemaToJsonSchema({
			name: { type: 'string' },
			surname: { type: 'string', optional: true }
		})
		expect(schema.type).toBe('object')
		expect(schema.required).toEqual(['name'])
		expect(required).toEqual(['name'])
		// $$strict defaults to true at runtime -> extra props are rejected
		expect(schema.additionalProperties).toBe(false)
	})

	it('allows additional properties when $$strict is false', () => {
		const { schema } = validationSchemaToJsonSchema({
			$$strict: false,
			page: { type: 'number', optional: true }
		})
		expect(schema.additionalProperties).toBe(true)
	})

	it('skips $$ meta keys', () => {
		const { schema } = validationSchemaToJsonSchema({
			$$strict: false,
			page: { type: 'number', optional: true }
		})
		expect(schema.properties).not.toHaveProperty('$$strict')
	})

	it('treats $$strict remove as allowing additional properties', () => {
		const { schema } = validationSchemaToJsonSchema({
			$$strict: 'remove',
			page: { type: 'number', optional: true }
		})
		expect(schema.additionalProperties).toBe(true)
	})

	it('marks string and array shorthand rules as required', () => {
		const { required } = validationSchemaToJsonSchema({
			email: 'email',
			tags: ['string']
		})
		expect(required).toEqual(['email', 'tags'])
	})

	it('marks optional shorthand-free object rules correctly', () => {
		const { required } = validationSchemaToJsonSchema({
			opt: { type: 'string', optional: true },
			req: { type: 'string' }
		})
		expect(required).toEqual(['req'])
	})
})

describe('validationSchemaToParameters', () => {
	it('marks optional fields as non-required query params', () => {
		const params = validationSchemaToParameters(
			{
				page: { type: 'number', optional: true },
				id: { type: 'string' }
			},
			'query'
		)
		expect(params).toHaveLength(2)
		expect(params[0]).toMatchObject({
			name: 'page',
			in: 'query',
			required: false
		})
		expect(params[1]).toMatchObject({ name: 'id', in: 'query', required: true })
	})

	it('always marks path params as required', () => {
		const params = validationSchemaToParameters(
			{ id: { type: 'string', optional: true } },
			'path'
		)
		expect(params[0]).toMatchObject({ in: 'path', required: true })
	})
})
