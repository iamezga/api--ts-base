import { RepositoryInterface } from '@/types/repository/RepositoryInterface'
import {
	Organization,
	OrganizationCreateInput,
	OrganizationUpdateInput
} from './Organization'
import { OrganizationFilters } from './OrganizationFilters'

/**
 * Result of the atomic organization bootstrap: the created organization plus
 * the ID of the owner membership created alongside it.
 */
export interface OwnerBootstrapResult {
	organization: Organization
	membershipId: string
}

/**
 * @interface OrganizationRepositoryInterface
 * @extends RepositoryInterface
 * @description Defines the contract for organization data access operations.
 * Extends base CRUD operations and adds organization-specific retrieval methods.
 *
 * Organizations represent tenants in the multi-tenant architecture.
 * Each organization has isolated data (users, roles, etc.).
 */
export interface OrganizationRepositoryInterface extends RepositoryInterface<
	Organization,
	OrganizationCreateInput,
	OrganizationUpdateInput,
	OrganizationFilters
> {
	createWithOwnerBootstrap(
		data: OrganizationCreateInput,
		userId: string
	): Promise<OwnerBootstrapResult>
	/**
	 * Finds an organization by its name.
	 *
	 * @param {string} name - The organization name to search for
	 * @returns {Promise<Organization | null>} The organization if found, null otherwise
	 */
	findByName(name: string): Promise<Organization | null>

	/**
	 * Finds an organization by its unique slug.
	 * Slugs are used for subdomain routing and URL identification.
	 *
	 * @param {string} slug - The organization slug to search for (e.g., 'acme', 'innovatech')
	 * @returns {Promise<Organization | null>} The organization if found, null otherwise
	 */
	findBySlug(slug: string): Promise<Organization | null>
}
