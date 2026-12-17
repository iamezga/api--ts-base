import { ValidationRule, ValidationSchema } from 'fastest-validator'

/**
 * @file fastestValidatorToOpenApi.ts
 * @description Converts fastest-validator `ValidationSchema` objects (the `data`
 * rules exported by each `*UseCaseRules` file) into OpenAPI/JSON Schema objects.
 * This keeps the OpenAPI specification generated from the same validation
 * definitions used at runtime — there is a single source of truth.
 */

type JsonSchema = Record<string, unknown>

/** Built-in fastest-validator type names mapped to JSON Schema types. */
const TYPE_MAP: Record<string, string> = {
	any: 'object',
	array: 'array',
	boolean: 'boolean',
	class: 'object',
	currency: 'number',
	date: 'string',
	email: 'string',
	enum: 'string',
	mac: 'string',
	number: 'number',
	object: 'object',
	objectID: 'string',
	string: 'string',
	tuple: 'array',
	url: 'string',
	uuid: 'string'
}

const FORMAT_MAP: Record<string, string> = {
	currency: 'double',
	date: 'date-time',
	email: 'email',
	mac: 'mac',
	objectID: 'objectid',
	url: 'uri',
	uuid: 'uuid'
}

/**
 * Custom validation aliases registered in `src/services/validationAliases`.
 * Aliases are referenced by name in `type` (e.g. `{ type: 'password' }`) but
 * their constraints live in the alias definition, so they are documented here.
 */
const ALIAS_SCHEMA_MAP: Record<string, JsonSchema> = {
	password: {
		type: 'string',
		writeOnly: true,
		minLength: 12,
		maxLength: 128,
		pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).+$',
		description:
			'Must be 12-128 characters and include uppercase, lowercase, number and special character'
	}
}

const isRuleObject = (
	rule: ValidationRule
): rule is ValidationRule & { optional?: boolean } =>
	typeof rule === 'object' && rule !== null && !Array.isArray(rule)

const patternToString = (pattern: unknown): string | undefined => {
	if (pattern instanceof RegExp) return pattern.source
	if (typeof pattern === 'string') return pattern
	return undefined
}

const applyLengthConstraints = (
	schema: JsonSchema,
	type: string,
	rule: Record<string, unknown>
) => {
	if (type === 'string') {
		if (typeof rule.min === 'number') schema.minLength = rule.min
		if (typeof rule.max === 'number') schema.maxLength = rule.max
		if (typeof rule.length === 'number') {
			schema.minLength = rule.length
			schema.maxLength = rule.length
		}
	} else if (type === 'number' || type === 'integer') {
		if (typeof rule.min === 'number') schema.minimum = rule.min
		if (typeof rule.max === 'number') schema.maximum = rule.max
	} else if (type === 'array') {
		if (typeof rule.min === 'number') schema.minItems = rule.min
		if (typeof rule.max === 'number') schema.maxItems = rule.max
	}
}

const applyCommonConstraints = (
	schema: JsonSchema,
	type: string,
	rule: Record<string, unknown>
) => {
	applyLengthConstraints(schema, type, rule)

	const pattern = patternToString(rule.pattern)
	if (pattern) schema.pattern = pattern

	if (rule.default !== undefined && rule.default !== null) {
		const value = rule.default
		if (
			typeof value === 'string' ||
			typeof value === 'number' ||
			typeof value === 'boolean'
		) {
			schema.default = value
		}
	}
}

const withNullable = (schema: JsonSchema, nullable: boolean): JsonSchema => {
	if (!nullable) return schema
	return { anyOf: [schema, { type: 'null' }] }
}

/**
 * Converts a single fastest-validator `ValidationRule` into a JSON Schema object.
 * Handles the rule forms used in this codebase: object rules, string shorthand
 * (type name) and arrays of rules (union types).
 */
export const ruleToJsonSchema = (rule: ValidationRule): JsonSchema => {
	// Union of rules -> anyOf
	if (Array.isArray(rule)) {
		return { anyOf: rule.map(item => ruleToJsonSchema(item)) }
	}

	// String shorthand: 'string', 'email', etc. or a custom alias name
	if (typeof rule === 'string') {
		if (ALIAS_SCHEMA_MAP[rule]) return { ...ALIAS_SCHEMA_MAP[rule] }
		const type = TYPE_MAP[rule] ?? 'object'
		const schema: JsonSchema = { type }
		const format = FORMAT_MAP[rule]
		if (format) schema.format = format
		return schema
	}

	if (!isRuleObject(rule)) return {}

	// Custom alias referenced by name (e.g. { type: 'password' })
	const typeName = typeof rule.type === 'string' ? rule.type : 'any'
	if (ALIAS_SCHEMA_MAP[typeName]) {
		return withNullable(
			{ ...ALIAS_SCHEMA_MAP[typeName] },
			rule.nullable === true
		)
	}

	// Unknown/custom inline validators -> permissive schema
	if (!TYPE_MAP[typeName] && typeName !== 'custom') return {}

	let type = TYPE_MAP[typeName] ?? 'object'
	if (typeName === 'number' && rule.integer === true) type = 'integer'

	const schema: JsonSchema = { type }

	// Object properties (fastest-validator supports `properties` and `props`)
	const properties = (rule.properties ?? rule.props) as
		ValidationSchema | undefined
	if (type === 'object' && properties) {
		const { schema: objectSchema } = validationSchemaToJsonSchema(properties)
		Object.assign(schema, objectSchema)
	}

	// Tuple items (array of rules) -> prefixItems
	if (type === 'array' && Array.isArray(rule.items)) {
		schema.prefixItems = (rule.items as ValidationRule[]).map(item =>
			ruleToJsonSchema(item)
		)
	} else if (type === 'array' && rule.items !== undefined) {
		schema.items = ruleToJsonSchema(rule.items as ValidationRule)
	}

	// Enum
	if (typeName === 'enum' && Array.isArray(rule.values)) {
		const values = rule.values.filter(
			(v): v is string | number | boolean =>
				typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
		)
		schema.enum = values
		const first = values.find(v => typeof v !== 'object')
		if (typeof first === 'string') schema.type = 'string'
		else if (typeof first === 'number')
			schema.type = Number.isInteger(first) ? 'integer' : 'number'
		else if (typeof first === 'boolean') schema.type = 'boolean'
	} else {
		const format = FORMAT_MAP[typeName]
		if (format) schema.format = format
		applyCommonConstraints(schema, type, rule)
	}

	return withNullable(schema, rule.nullable === true)
}

export interface JsonSchemaObjectResult {
	schema: JsonSchema
	required: string[]
}

/**
 * Converts a fastest-validator `ValidationSchema` (field -> rule map) into a
 * JSON Schema object plus the list of required field names.
 * Meta keys (`$$strict`, `$$async`, ...) are skipped.
 */
export const validationSchemaToJsonSchema = (
	schema: ValidationSchema = {}
): JsonSchemaObjectResult => {
	const properties: Record<string, JsonSchema> = {}
	const required: string[] = []

	for (const [field, rule] of Object.entries(schema)) {
		if (field.startsWith('$$')) continue
		properties[field] = ruleToJsonSchema(rule)
		if (isRuleObject(rule) && rule.optional !== true) {
			required.push(field)
		} else if (typeof rule === 'string' || Array.isArray(rule)) {
			required.push(field)
		}
	}

	const result: JsonSchema = {
		type: 'object',
		properties
	}
	if (required.length) result.required = required
	// validationService compiles with $$strict: true unless the schema opts out,
	// so unknown properties are rejected at runtime by default.
	result.additionalProperties =
		schema.$$strict === false || schema.$$strict === 'remove'

	return { schema: result, required }
}

/**
 * Converts a `ValidationSchema` into an array of OpenAPI parameter objects
 * (used for query/path parameters derived from GET rules).
 */
export const validationSchemaToParameters = (
	schema: ValidationSchema = {},
	location: 'query' | 'path' = 'query'
) => {
	return Object.entries(schema)
		.filter(([field]) => !field.startsWith('$$'))
		.map(([name, rule]) => {
			const isOptional = isRuleObject(rule) && rule.optional === true
			return {
				name,
				in: location,
				required: location === 'path' ? true : !isOptional,
				schema: ruleToJsonSchema(rule)
			}
		})
}
