import { JobInterface } from '@/types/job/JobInterface'

export interface MembershipListJobInterface extends JobInterface {
	getData(): {
		page?: number
		limit?: number
		sortBy?: string
		sortOrder?: 'asc' | 'desc'
		userId?: string
		roleId?: string
		status?: string
	}
}
