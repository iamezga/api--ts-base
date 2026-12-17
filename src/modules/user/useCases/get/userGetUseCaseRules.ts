import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const userGetUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'string',
			empty: false
		}
	}
}
