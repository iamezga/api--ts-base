import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const organizationListUseCaseRules: UseCaseRules = {
	data: {
		$$strict: false,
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
			type: 'string',
			optional: true,
			empty: false
		},
		sortOrder: {
			type: 'enum',
			values: ['asc', 'desc'],
			optional: true
		},
		name: {
			type: 'string',
			optional: true,
			empty: false
		}
	}
}
