import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface OrganizationMineJobInterface
 * @description Defines the specific structure of the Job for the
 * OrganizationMineUseCase. No request data is needed — the result is
 * derived entirely from the authenticated user.
 */
export interface OrganizationMineJobInterface extends JobInterface {
	getData(): Record<string, never>
}
