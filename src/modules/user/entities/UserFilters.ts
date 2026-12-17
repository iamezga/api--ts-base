/**
 * @interface UserFilters
 * @description Filters for querying users. All fields are optional.
 */
export interface UserFilters {
	organizationId?: string
	/** Case-insensitive substring match on the user email. */
	email?: string
	/** Filter by user status (e.g. 'active', 'inactive', 'suspended'). */
	status?: string
}
