import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface UserGetJobInterface
 * @description Defines the specific structure of the Job for the UserGetUseCase.
 */
export interface UserGetJobInterface extends JobInterface {
	getData(): {
		id: string
	}
}
