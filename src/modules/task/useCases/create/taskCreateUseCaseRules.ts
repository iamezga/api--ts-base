import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const taskCreateUseCaseRules: UseCaseRules = {
	data: {
		title: {
			type: 'string',
			empty: false,
			trim: true,
			max: 200
		},
		description: {
			type: 'string',
			optional: true,
			nullable: true
		},
		status: {
			type: 'enum',
			values: ['PENDING', 'IN_PROGRESS', 'COMPLETED'],
			optional: true,
			default: 'PENDING'
		},
		dueDate: {
			type: 'date',
			convert: true,
			optional: true,
			nullable: true
		}
	}
}
