import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface AuthMeJobInterface
 * @description Defines the specific structure of the Job for the AuthMeUseCase.
 * No request data is needed — the user context is already in the authenticated job.
 */
export interface AuthMeJobInterface extends JobInterface {
	getData(): Record<string, never>
}
