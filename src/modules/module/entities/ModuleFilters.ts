import { BaseFilters } from '@/types/repository/RepositoryInterface'

export interface ModuleFilters extends BaseFilters {
	active?: boolean
	key?: string
}
