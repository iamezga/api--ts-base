import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const membershipUpdateUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'uuid',
			empty: false
		},
		roleId: {
			type: 'uuid',
			empty: false,
			optional: true
		},
		status: {
			type: 'enum',
			values: ['pending', 'active', 'inactive', 'rejected'],
			optional: true
		},
		config: {
			type: 'object',
			optional: true
		}
	}
}
