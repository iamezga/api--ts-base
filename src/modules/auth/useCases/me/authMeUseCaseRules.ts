import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

/**
 * No request data needed — the user context is fully populated by the auth middleware.
 */
export const authMeUseCaseRules: UseCaseRules = {
	data: {}
}
