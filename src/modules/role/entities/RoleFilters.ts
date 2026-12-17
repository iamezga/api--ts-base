/**
 * @interface RoleFilters
 * @description Filters for querying roles. All fields are optional.
 */
export interface RoleFilters {
	organizationId?: string
	/** Case-insensitive substring match on the role name. */
	name?: string
	/** When true, inactive roles are included. Defaults to active-only. */
	includeInactive?: boolean
}
