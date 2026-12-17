/**
 * @interface PermissionFilters
 * @description Filters for querying permissions. All fields are optional.
 */
export interface PermissionFilters {
	organizationId?: string
	/** Filter by active status. */
	active?: boolean
	/** Case-insensitive substring match on the permission key (e.g. 'user.create'). */
	key?: string
	/** Filter permissions by their module ID. */
	moduleId?: string
}
