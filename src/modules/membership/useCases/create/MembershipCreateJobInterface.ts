import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface MembershipCreateJobInterface
 * @description Defines the specific structure of the Job for the MembershipCreateUseCase.
 * It extends the base JobInterface to strongly type the expected input data for membership creation.
 * This use case connects a user to an organization with a specific role, supporting both
 * self-assignment (for organization owners) and admin-driven assignment.
 */
export interface MembershipCreateJobInterface extends JobInterface {
	/**
	 * Overrides the generic getData method to return the specific input for membership creation.
	 * @returns {MembershipCreateInput} The membership data required for creation.
	 */
	getData(): {
		userId: string
		organizationId: string
		roleId: string
		isOwner?: boolean
		status?: string // "pending", "active", "rejected"
		config?: Record<string, unknown>
	}
}
