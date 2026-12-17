import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface UserUpdateJobInterface
 * @description Defines the specific structure of the Job for the UserUpdateUseCase.
 */
export interface UserUpdateJobInterface extends JobInterface {
	getData(): {
		id: string
		name?: string
		surname?: string | null
		email?: string
		status?: string
		config?: Record<string, unknown>
	}
}
