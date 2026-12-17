import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const taskListUseCaseRules: UseCaseRules = {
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
			type: 'enum',
			values: ['createdAt', 'updatedAt', 'dueDate', 'title', 'status'],
			optional: true
		},
		sortOrder: {
			type: 'enum',
			values: ['asc', 'desc'],
			optional: true
		},
		title: {
			type: 'string',
			optional: true,
			empty: false
		},
		status: {
			type: 'enum',
			values: ['PENDING', 'IN_PROGRESS', 'COMPLETED'],
			optional: true
		}
	}
}
