import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import Validator, {
	AsyncCheckFunction,
	SyncCheckFunction,
	ValidationSchema,
	ValidatorConstructorOptions
} from 'fastest-validator'
import * as aliases from './validationAliases'

export interface ValidationMeta {
	[key: string]: unknown
	validator: ValidationService
	job?: JobInterface
	container?: DependencyContainer
}

export interface ValidationContextInterface {
	[key: string]: unknown
	meta: ValidationMeta
}

export class ValidationService extends Validator {
	private _cache: Record<string, SyncCheckFunction | AsyncCheckFunction> = {}

	constructor(options?: ValidatorConstructorOptions) {
		super({
			...options,
			useNewCustomCheckerFunction: true
		})
	}

	compile(schema: ValidationSchema | ValidationSchema[]) {
		const key = JSON.stringify(schema)
		if (!this._cache[key]) {
			this._cache[key] = super.compile(schema)
		}
		return this._cache[key]
	}

	async validate(
		value: unknown,
		schema: ValidationSchema,
		meta: Omit<ValidationMeta, 'validator'> = {}
	) {
		const check = this.compile({ $$async: true, $$strict: true, ...schema })
		const errors = await check(value, { meta: { ...meta, validator: this } })
		return Array.isArray(errors) ? errors : []
	}
}

const validator = new ValidationService()

Object.entries(aliases).forEach(([alias, rules]) =>
	validator.alias(alias, rules)
)

export { validator }
