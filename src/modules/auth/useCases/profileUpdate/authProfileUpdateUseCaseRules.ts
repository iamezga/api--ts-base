import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

/**
 * Allowlisted self-service profile fields. `email` is intentionally absent:
 * changing it requires re-verification and belongs to a dedicated flow.
 * `config` accepts any JSON object and is merged shallowly over the stored
 * user config inside the use case.
 */
export const authProfileUpdateUseCaseRules: UseCaseRules = {
	data: {
		name: {
			type: 'string',
			empty: false,
			trim: true,
			optional: true
		},
		surname: {
			type: 'string',
			empty: true,
			trim: true,
			optional: true,
			nullable: true
		},
		config: {
			type: 'object',
			optional: true,
			props: {},
			strict: false
		}
	}
}
