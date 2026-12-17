import { JobInterface } from '@/types/job/JobInterface'
import { ModuleFilters } from '../../entities/ModuleFilters'

export interface ModuleListJobInterface extends JobInterface {
	getData(): Pick<ModuleFilters, 'active' | 'key'> & {
		page?: number
		limit?: number
		sortBy?: string
		sortOrder?: 'asc' | 'desc'
	}
}
