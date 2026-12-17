import type { Membership } from '@/modules/membership/entities/Membership'
import type { Organization } from './Organization'

/**
 * @interface OrganizationMineItem
 * @description A single row of the "my organizations" self-service view:
 * the caller's membership joined with the full organization entity.
 * `isActive` flags the membership currently selected in the session so
 * clients can mark or sort it first.
 */
export interface OrganizationMineItem {
	membershipId: string
	status: string
	isOwner: boolean
	isActive: boolean
	role: Membership['role']
	organization: Organization
}
