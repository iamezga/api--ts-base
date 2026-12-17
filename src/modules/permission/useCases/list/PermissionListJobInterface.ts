import { JobInterface } from '@/types/job/JobInterface'
import { PermissionFilters } from '../../entities/PermissionFilters'

export interface PermissionListJobInterface extends JobInterface {
	getData(): Pick<PermissionFilters, 'active' | 'key' | 'moduleId'> & {
		page?: number
		limit?: number
		sortBy?: string
		sortOrder?: 'asc' | 'desc'
	}
}
