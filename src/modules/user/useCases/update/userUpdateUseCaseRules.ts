import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const userUpdateUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'string',
			empty: false
		},
		name: {
			type: 'string',
			empty: false,
			trim: true,
			optional: true
		},
		surname: {
			type: 'string',
			empty: true,
			trim: true,
			optional: true,
			nullable: true
		},
		email: {
			type: 'email',
			normalize: true,
			optional: true
		},
		status: {
			type: 'string',
			optional: true,
			empty: false
		},
		config: {
			type: 'object',
			optional: true
		}
	}
}
