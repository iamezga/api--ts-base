import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface OrganizationUpdateJobInterface
 * @description Defines the specific structure of the Job for the OrganizationUpdateUseCase.
 */
export interface OrganizationUpdateJobInterface extends JobInterface {
	getData(): {
		id: string
		name?: string
		slug?: string
		email?: string | null
		phone?: string | null
		address?: string | null
		timezone?: string
		config?: Record<string, unknown>
	}
}
