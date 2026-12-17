import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const authPasswordChangeUseCaseRules: UseCaseRules = {
	data: {
		currentPassword: {
			type: 'string',
			empty: false,
			min: 1,
			max: 128
		},
		newPassword: { type: 'password' }
	}
}
