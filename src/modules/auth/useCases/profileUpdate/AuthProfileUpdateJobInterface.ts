import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface AuthProfileUpdateJobInterface
 * @description Defines the specific structure of the Job for the
 * AuthProfileUpdateUseCase. All fields are optional — the use case updates
 * only what the caller provides.
 */
export interface AuthProfileUpdateJobInterface extends JobInterface {
	getData(): {
		name?: string
		surname?: string | null
		config?: Record<string, unknown>
	}
}
