import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const authSessionRevokeUseCaseRules: UseCaseRules = {
	data: {
		sessionId: {
			type: 'string',
			empty: false,
			min: 1,
			max: 128
		}
	}
}
