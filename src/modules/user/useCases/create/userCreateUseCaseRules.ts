import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

/**
 * @const userCreateUseCaseRules
 * @description Defines the validation rules for the UserCreateUseCase.
 * Validates user creation data without organizational context (no organizationId or roleId).
 */
export const userCreateUseCaseRules: UseCaseRules = {
	data: {
		name: {
			type: 'string',
			empty: false,
			trim: true
		},
		surname: {
			type: 'string',
			empty: true, // Surname can be empty
			trim: true,
			optional: true
		},
		email: {
			type: 'email',
			normalize: true
		},
		password: {
			type: 'password'
		},
		active: {
			type: 'boolean',
			optional: true,
			default: true
		},
		config: {
			type: 'object',
			optional: true,
			default: {}
		}
	}
}
