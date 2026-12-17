/**
 * @interface OrganizationFilters
 * @description Filters for querying organizations. All fields are optional.
 */
export interface OrganizationFilters {
	organizationId?: string
	/** Case-insensitive substring match on the organization name. */
	name?: string
}
