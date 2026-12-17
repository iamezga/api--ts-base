import { BadRequestError, NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { SessionContext } from '@/modules/session/entities/Session'
import { Membership } from '../../entities/Membership'
import { MembershipUpdateJobInterface } from './MembershipUpdateJobInterface'

export class MembershipUpdateUseCase extends UseCase<MembershipUpdateJobInterface> {
	static readonly permission = 'membership.update'

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: MembershipUpdateJobInterface
	): Promise<UseCaseResponseInterface<Membership>> {
		const { id, roleId, status, config } = job.getData()
		const membershipRepo = this.container.repositoryManager.get('membership')
		const membership = await membershipRepo.findById(id)
		if (!membership) {
			throw new NotFoundError(`Membership with ID '${id}' not found`)
		}

		assertTenantScope(job, membership.organization.id)

		if (membership.isOwner && status !== undefined && status !== 'active') {
			const ownerCount = await membershipRepo.countOwnersByOrganization(
				membership.organization.id
			)
			if (ownerCount <= 1) {
				throw new BadRequestError(
					'Cannot remove the active status of the only owner of an organization'
				)
			}
		}

		if (roleId) {
			const role = await this.container.repositoryManager
				.get('role')
				.findById(roleId)
			if (!role || !role.active) {
				throw new BadRequestError('Role not found or not assignable')
			}
			if (role.organizationId !== membership.organization.id) {
				throw new BadRequestError('Role does not belong to this organization')
			}
		}

		const updateData = {
			...(roleId ? { roleId } : {}),
			...(status !== undefined ? { status } : {}),
			...(config !== undefined ? { config } : {})
		}

		const updated = await membershipRepo.update(
			id,
			updateData,
			membership.organization.id
		)

		// Role changes alter the effective permissions stored in the member's
		// session context, so sessions must be refreshed. Deactivated
		// memberships are skipped: their session context is stale by design
		// until the membership is reactivated.
		const membershipAccessChanged = roleId !== undefined
		const membershipRemainsActive = (status ?? membership.status) === 'active'

		if (
			membershipAccessChanged &&
			membershipRemainsActive &&
			membership.userId
		) {
			const sessionRepo = this.container.repositoryManager.get('session')
			const sessionIds = await sessionRepo.getUserSessionIds(membership.userId)

			if (sessionIds.length > 0) {
				const permissions = await membershipRepo.getPermissions(membership.id)

				for (const sessionId of sessionIds) {
					const metadata = await sessionRepo.getSessionMetadata(sessionId)
					const context = await sessionRepo.getSessionContext(sessionId)
					if (
						!metadata ||
						!context ||
						context.activeMembership?.id !== membership.id
					) {
						continue
					}

					const updatedContext: SessionContext = {
						...context,
						activeMembership: {
							...context.activeMembership,
							role: updated.role,
							permissions
						}
					}
					const refreshed = await sessionRepo.updateSessionContext(
						sessionId,
						updatedContext,
						metadata.maxSessionTime
					)
					if (!refreshed) {
						this.container.logger.warn(
							{ sessionId, membershipId: membership.id },
							'Could not refresh Redis context after membership update'
						)
					}
				}
			}
		}

		return {
			data: updated,
			metadata: {
				attempts: job.getAttempts(),
				message: 'Membership updated successfully.'
			}
		}
	}
}
