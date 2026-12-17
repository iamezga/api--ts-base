import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

/**
 * @const authLoginUseCaseRules
 * @description Defines the validation rules for the AuthLoginUseCase's input data.
 */
export const authLoginUseCaseRules: UseCaseRules = {
	data: {
		email: {
			type: 'email',
			normalize: true
		},
		password: { type: 'password' }
	}
}
