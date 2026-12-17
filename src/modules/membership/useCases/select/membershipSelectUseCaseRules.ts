import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const membershipSelectUseCaseRules: UseCaseRules = {
	data: {
		id: {
			type: 'uuid'
		}
	}
}
