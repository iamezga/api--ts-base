import { UserAuthDetails } from '@/modules/auth/entities/AuthDataTypes'
import { TransactionContext } from '@/types/services/TransactionRunner'
import { RepositoryInterface } from '@/types/repository/RepositoryInterface'
import { User, UserCreateInput, UserStatus, UserUpdateInput } from './User'
import { UserFilters } from './UserFilters'

/**
 * @interface UserRepositoryInterface
 * @extends RepositoryInterface
 * @description Defines the contract for user data access operations.
 * Extends base CRUD operations and adds user-specific retrieval methods
 * including authentication details and status checks.
 *
 * This interface ensures data isolation by organization (multi-tenancy)
 * and provides methods for user lookup by email, authentication verification,
 * and status checking.
 */
export interface UserRepositoryInterface extends RepositoryInterface<
	User,
	UserCreateInput,
	UserUpdateInput,
	UserFilters
> {
	/**
	 * Finds a user by their email
	 *
	 * @param {string} email - The email address to search for
	 * @returns {Promise<User | null>} The user entity if found, null otherwise
	 */
	findByEmail(email: string): Promise<User | null>

	/**
	 * Retrieves complete authentication details for a user by email.
	 * Includes user data, role, permissions, and organization information.
	 *
	 * @param {string} email - The email address to search for
	 * @returns {Promise<UserAuthDetails | null>} Complete auth details if found, null otherwise
	 */
	findUserAuthDetailsByEmail(email: string): Promise<UserAuthDetails | null>

	/**
	 * Retrieves the current status of a user (active/inactive).
	 *
	 * @param {string} id - The user ID
	 * @returns {Promise<UserStatus | null>} The user status if found, null otherwise
	 */
	findStatusById(id: string): Promise<UserStatus | null>

	/**
	 * Stamps the user's last successful authentication timestamp.
	 * Called by the session-issuing flow; intended as best-effort telemetry.
	 *
	 * @param {string} id - The user ID
	 * @param {Date} lastLoginAt - The authentication timestamp to record
	 */
	updateLastLogin(id: string, lastLoginAt: Date): Promise<void>

	create(data: UserCreateInput, transaction?: TransactionContext): Promise<User>
	// The union keeps this override assignable to RepositoryInterface.update,
	// whose third parameter is the legacy `organizationId?: string` slot.
	update(
		id: string,
		data: UserUpdateInput,
		transaction?: TransactionContext | string
	): Promise<User>

	/**
	 * Permanently removes a user record from the database (hard delete).
	 * Reserved for compensating transactions — use the soft-delete `delete` for
	 * normal user removal flows.
	 *
	 * @param {string} id - The user ID
	 * @returns {Promise<boolean>} True if the record was removed
	 */
	hardDelete(id: string, transaction?: TransactionContext): Promise<boolean>
}
