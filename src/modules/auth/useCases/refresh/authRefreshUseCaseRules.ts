import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

/**
 * @const authRefreshUseCaseRules
 * @description Validation rules for AuthRefreshUseCase — no input payload;
 * the credential is the `refresh_token` cookie read from job metadata.
 */
export const authRefreshUseCaseRules: UseCaseRules = {
	data: {}
}
