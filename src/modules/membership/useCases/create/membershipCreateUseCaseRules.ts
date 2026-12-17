import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

/**
 * @const membershipCreateUseCaseRules
 * @description Defines the validation rules for the MembershipCreateUseCase.
 * Validates membership creation data including user, organization, role references and status.
 */
export const membershipCreateUseCaseRules: UseCaseRules = {
	data: {
		userId: {
			type: 'uuid',
			empty: false
		},
		organizationId: {
			type: 'uuid',
			empty: false
		},
		roleId: {
			type: 'uuid',
			empty: false
		},
		isOwner: {
			type: 'boolean',
			optional: true,
			default: false
		},
		status: {
			type: 'enum',
			values: ['pending', 'active', 'rejected'],
			optional: true,
			default: 'pending'
		},
		config: {
			type: 'object',
			optional: true,
			default: {}
		}
	}
}
