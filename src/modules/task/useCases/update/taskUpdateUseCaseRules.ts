import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const taskUpdateUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'uuid',
			empty: false
		},
		title: {
			type: 'string',
			empty: false,
			trim: true,
			max: 200,
			optional: true
		},
		description: {
			type: 'string',
			optional: true,
			nullable: true
		},
		status: {
			type: 'enum',
			values: ['PENDING', 'IN_PROGRESS', 'COMPLETED'],
			optional: true
		},
		dueDate: {
			type: 'date',
			convert: true,
			optional: true,
			nullable: true
		}
	}
}
