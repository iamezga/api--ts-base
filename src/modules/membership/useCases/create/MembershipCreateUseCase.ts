import { BadRequestError, NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Membership } from '../../entities/Membership'
import { MembershipCreateJobInterface } from './MembershipCreateJobInterface'

/**
 * @class MembershipCreateUseCase
 * @description Handles the creation of a new membership connecting a user to an organization.
 * Supports both self-assignment (for organization owners creating their own membership) and
 * admin-driven assignment (for adding users to existing organizations).
 * Validates that user, organization, and role exist before creating the membership.
 * @permission membership.create
 */
export class MembershipCreateUseCase extends UseCase<MembershipCreateJobInterface> {
	static readonly permission: string = 'membership.create'

	constructor(container: DependencyContainer) {
		super(container)
	}

	/**
	 * Provides the validation schema and data for the `membership.create` permission check.
	 * @param {JobInterface} job - The job object containing the user context and request metadata.
	 * @param {DependencyContainer} container - The application's dependency container.
	 * @returns {Promise<UseCasePermissionValidationData>} A promise that resolves to the schema and data for validation.
	 */
	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	/**
	 * Executes the business logic for creating a new membership.
	 * Validates that user, organization, and role exist, then creates the membership.
	 * @param {MembershipCreateJobInterface} job - The Job object containing the membership data.
	 * @returns {Promise<UseCaseResponseInterface<Membership>>} A promise that resolves to the created membership entity.
	 * @throws {NotFoundError} If user, organization, or role is not found.
	 * @throws {BadRequestError} If the role doesn't belong to the organization or if membership already exists.
	 */
	public async run(
		job: MembershipCreateJobInterface
	): Promise<UseCaseResponseInterface<Membership>> {
		const { userId, organizationId, roleId, isOwner, status, config } =
			job.getData()

		assertTenantScope(job, organizationId)

		const user = await this.container.repositoryManager
			.get('user')
			.findById(userId)
		if (!user) {
			throw new NotFoundError('User not found')
		}

		const organization = await this.container.repositoryManager
			.get('organization')
			.findById(organizationId)
		if (!organization) {
			throw new NotFoundError('Organization not found')
		}

		const role = await this.container.repositoryManager
			.get('role')
			.findById(roleId)
		if (!role) {
			throw new NotFoundError('Role not found')
		}

		if (!role.active || role.organizationId !== organizationId) {
			throw new BadRequestError('Role is inactive or not assignable')
		}

		if (isOwner === true) {
			throw new BadRequestError(
				'Ownership must be granted through the ownership transfer flow'
			)
		}

		const membershipRepository =
			this.container.repositoryManager.get('membership')
		const existingMembership =
			await membershipRepository.findByUserAndOrganization(
				userId,
				organizationId
			)
		if (existingMembership) {
			throw new BadRequestError(
				'User already has a membership in this organization'
			)
		}

		const membershipData = {
			userId,
			organizationId,
			roleId,
			isOwner: false,
			status: status || 'pending',
			config: config || {},
			invitedAt: null,
			joinedAt: status === 'active' ? new Date() : null
		}

		const createdMembership = await membershipRepository.create(membershipData)

		return {
			data: createdMembership,
			metadata: {
				attempts: job.getAttempts(),
				message: 'Membership created successfully.'
			}
		}
	}
}
