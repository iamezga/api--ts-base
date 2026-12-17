import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface UserCreateJobInterface
 * @description Defines the specific structure of the Job for the UserCreateUseCase.
 * It extends the base JobInterface to strongly type the expected input data for user creation.
 * This use case creates a user without organizational context (no organization or role assignment).
 * Use this for admin user creation or when the user will be assigned to an organization later.
 */
export interface UserCreateJobInterface extends JobInterface {
	/**
	 * Overrides the generic getData method to return the specific input for user creation.
	 * @returns {UserCreateInput} The user data required to create a new user.
	 */
	getData(): {
		name: string
		surname?: string | null
		email: string
		password: string
		active?: boolean
		config?: Record<string, unknown>
	}
}
