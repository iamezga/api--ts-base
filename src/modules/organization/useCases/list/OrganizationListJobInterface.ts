import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface OrganizationListJobInterface
 * @description Defines the specific structure of the Job for the OrganizationListUseCase.
 */
export interface OrganizationListJobInterface extends JobInterface {
	getData(): {
		page?: number
		limit?: number
		sortBy?: string
		sortOrder?: 'asc' | 'desc'
		name?: string
	}
}
