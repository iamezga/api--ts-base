import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const userDeleteUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'string',
			empty: false
		}
	}
}
