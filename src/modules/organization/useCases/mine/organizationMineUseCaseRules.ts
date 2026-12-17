import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

/**
 * No request data needed — the use case lists the authenticated user's own
 * memberships.
 */
export const organizationMineUseCaseRules: UseCaseRules = {
	data: {}
}
