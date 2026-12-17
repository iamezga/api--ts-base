/**
 * @interface MembershipFilters
 * @description Filters for querying memberships. All fields are optional.
 */
export interface MembershipFilters {
	organizationId?: string
	userId?: string
	roleId?: string
	/** Filter by membership status (e.g. 'active', 'pending', 'suspended'). */
	status?: string
}
