import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const organizationUpdateUseCaseRules: UseCaseRules = {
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
		slug: {
			type: 'string',
			empty: false,
			trim: true,
			optional: true,
			pattern: /^[a-z0-9-]+$/
		},
		email: {
			type: 'email',
			optional: true,
			nullable: true
		},
		phone: {
			type: 'string',
			optional: true,
			nullable: true
		},
		address: {
			type: 'string',
			optional: true,
			nullable: true
		},
		timezone: {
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
