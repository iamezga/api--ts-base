import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const moduleGetUseCaseRules: UseCaseRules = {
	data: {
		id: { type: 'uuid', empty: false }
	}
}
