import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const organizationGetUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'string',
			empty: false
		}
	}
}
