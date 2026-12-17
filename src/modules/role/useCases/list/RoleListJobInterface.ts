import { JobInterface } from '@/types/job/JobInterface'

export interface RoleListJobInterface extends JobInterface {
	getData(): {
		page?: number
		limit?: number
		sortBy?: string
		sortOrder?: 'asc' | 'desc'
		name?: string
	}
}
