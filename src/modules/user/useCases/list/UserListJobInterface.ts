import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface UserListJobInterface
 * @description Defines the specific structure of the Job for the UserListUseCase.
 */
export interface UserListJobInterface extends JobInterface {
	getData(): {
		page?: number
		limit?: number
		sortBy?: string
		sortOrder?: 'asc' | 'desc'
		email?: string
		status?: string
	}
}
