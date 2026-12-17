import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface OrganizationGetJobInterface
 * @description Defines the specific structure of the Job for the OrganizationGetUseCase.
 */
export interface OrganizationGetJobInterface extends JobInterface {
	getData(): {
		id: string
	}
}
