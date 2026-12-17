import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const taskGetUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'uuid',
			empty: false
		}
	}
}
