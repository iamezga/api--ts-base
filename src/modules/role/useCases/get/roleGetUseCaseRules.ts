import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const roleGetUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'string',
			empty: false
		}
	}
}
