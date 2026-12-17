import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'

export const permissionGetUseCaseRules: UseCaseRules = {
	data: { id: { type: 'uuid' } }
}
