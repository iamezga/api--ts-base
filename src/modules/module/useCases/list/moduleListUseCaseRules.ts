import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const moduleListUseCaseRules: UseCaseRules = {
	data: {
		page: {
			type: 'number',
			integer: true,
			min: 1,
			optional: true,
			convert: true
		},
		limit: {
			type: 'number',
			integer: true,
			min: 1,
			max: 100,
			optional: true,
			convert: true
		},
		sortBy: {
			type: 'enum',
			values: ['id', 'key', 'label', 'active', 'createdAt', 'updatedAt'],
			optional: true
		},
		sortOrder: { type: 'enum', values: ['asc', 'desc'], optional: true },
		key: { type: 'string', empty: false, optional: true },
		active: { type: 'boolean', optional: true, convert: true }
	}
}
