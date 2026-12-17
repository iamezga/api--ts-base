import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface UserDeleteJobInterface
 * @description Defines the specific structure of the Job for the UserDeleteUseCase.
 */
export interface UserDeleteJobInterface extends JobInterface {
	getData(): {
		id: string
	}
}
