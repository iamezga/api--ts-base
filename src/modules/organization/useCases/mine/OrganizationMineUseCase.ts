import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { OrganizationMineItem } from '../../entities/OrganizationMineItem'
import { OrganizationMineJobInterface } from './OrganizationMineJobInterface'

/**
 * @class OrganizationMineUseCase
 * @description Returns every organization the authenticated user belongs
 * to, joined with the full organization entity (plan, scope, type).
 *
 * Self-service "my organizations" view for the user settings panel:
 * `organization.list` only exposes the active organization to TENANT
 * users, so this use case resolves the caller's memberships directly.
 * Memberships whose organization was deleted drop out because
 * `organization.findById` filters `deletedAt`.
 *
 * It is a user capability, not a permission: any authenticated user may
 * run it — no `static permission`, no module guard, no tenant scope.
 */
export class OrganizationMineUseCase extends UseCase<
	OrganizationMineJobInterface,
	UseCaseResponseInterface<OrganizationMineItem[]>
> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	public async run(
		job: OrganizationMineJobInterface
	): Promise<UseCaseResponseInterface<OrganizationMineItem[]>> {
		const user = job.getUser()
		const membershipRepository =
			this.container.repositoryManager.get('membership')
		const organizationRepository =
			this.container.repositoryManager.get('organization')

		const memberships = await membershipRepository.findAllByUser(user.id)

		const organizationIds = [
			...new Set(memberships.map(membership => membership.organization.id))
		]
		const organizations = await Promise.all(
			organizationIds.map(id => organizationRepository.findById(id))
		)
		const organizationById = new Map(
			organizations
				.filter(organization => organization !== null)
				.map(organization => [organization!.id, organization!])
		)

		const items = memberships
			.map((membership): OrganizationMineItem | null => {
				const organization = organizationById.get(membership.organization.id)
				if (!organization) return null
				return {
					membershipId: membership.id,
					status: membership.status,
					isOwner: membership.isOwner,
					isActive: membership.id === user.membership?.id,
					role: membership.role,
					organization
				}
			})
			.filter((item): item is OrganizationMineItem => item !== null)

		items.sort(
			(a, b) =>
				Number(b.isActive) - Number(a.isActive) ||
				a.organization.name.localeCompare(b.organization.name)
		)

		return {
			data: items,
			metadata: {
				attempts: job.getAttempts(),
				message: 'Organizations retrieved successfully.'
			}
		}
	}
}
