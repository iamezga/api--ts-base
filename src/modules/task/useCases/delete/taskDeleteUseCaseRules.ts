import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const taskDeleteUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'uuid',
			empty: false
		}
	}
}
