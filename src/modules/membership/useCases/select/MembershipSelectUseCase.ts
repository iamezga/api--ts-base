import {
	AppError,
	ForbiddenError,
	HttpStatusCode,
	NotFoundError,
	UnauthorizedError
} from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { Membership } from '@/modules/membership/entities/Membership'
import { SessionContext } from '@/modules/session/entities/Session'
import { AuthenticatedUser } from '@/modules/user/entities/User'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { MembershipSelectJobInterface } from './MembershipSelectJobInterface'

interface MembershipSelectOutput {
	activeMembership: {
		id: string
		organization: Membership['organization']
		role: Membership['role']
		status: string
		selectedAt: number
	}
}

export class MembershipSelectUseCase extends UseCase<
	MembershipSelectJobInterface,
	UseCaseResponseInterface<MembershipSelectOutput>
> {
	static readonly permission = 'membership.select'

	constructor(container: DependencyContainer) {
		super(container)
	}

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	async run(
		job: MembershipSelectJobInterface
	): Promise<UseCaseResponseInterface<MembershipSelectOutput>> {
		const { id } = job.getData()
		const { sessionId } = job.getMeta()

		if (!sessionId) {
			throw new UnauthorizedError('Authentication failed.')
		}

		const authenticatedUser = job.getUser() as AuthenticatedUser
		const userMemberships = Array.isArray(authenticatedUser.memberships)
			? authenticatedUser.memberships
			: []

		const canSelectMembership = userMemberships.some(
			(membership: { id: string }) => membership.id === id
		)

		if (!canSelectMembership) {
			await this.container.services.auditService.record(
				'security.forbidden_access',
				job,
				'membership',
				id,
				{
					reason: 'membership_not_owned',
					sessionId,
					membershipId: id
				},
				undefined,
				{
					category: 'security',
					severity: 'warning',
					result: {
						status: 'denied',
						errorCode: 'membership_select_forbidden',
						message: 'You do not have access to this membership.'
					},
					tags: ['membership', 'selection']
				}
			)

			throw new ForbiddenError('You do not have access to this membership.')
		}

		const membershipRepository =
			this.container.repositoryManager.get('membership')
		const sessionRepository = this.container.repositoryManager.get('session')

		const membership = await membershipRepository.findByIdAnyStatus(id)

		if (!membership) {
			throw new NotFoundError('Membership not found')
		}
		if (membership.status === 'suspended') {
			throw new ForbiddenError('This membership is suspended.')
		}
		if (membership.status !== 'active') {
			throw new NotFoundError('Membership not found')
		}

		const permissions = await membershipRepository.getPermissions(id)

		const sessionMetadata =
			await sessionRepository.getSessionMetadata(sessionId)
		if (!sessionMetadata) {
			throw new UnauthorizedError('Authentication failed.')
		}

		const sessionContext: SessionContext | null =
			await sessionRepository.getSessionContext(sessionId)
		if (!sessionContext) {
			await sessionRepository.deleteSession(sessionId)
			throw new UnauthorizedError('Authentication failed.')
		}

		const selectedAt = Date.now()
		const updatedContext: SessionContext = {
			...sessionContext,
			activeMembership: {
				id: membership.id,
				organization: membership.organization,
				role: membership.role,
				status: membership.status,
				permissions,
				selectedAt
			}
		}

		const updated = await sessionRepository.updateSessionContext(
			sessionId,
			updatedContext,
			sessionMetadata.maxSessionTime
		)

		if (!updated) {
			throw new AppError(
				'Could not update session context in Redis.',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		job.setUser({
			...authenticatedUser,
			membership: {
				id: membership.id,
				organization: membership.organization,
				role: membership.role,
				status: membership.status,
				isOwner: membership.isOwner,
				permissions
			},
			memberships: updatedContext.memberships
		})

		await this.container.services.auditService.record(
			'membership.selected',
			job,
			'membership',
			membership.id,
			{
				sessionId,
				organizationId: membership.organization?.id,
				roleId: membership.role?.id,
				selectedAt
			},
			undefined,
			{
				category: 'operational',
				severity: 'info',
				result: {
					status: 'success'
				},
				tags: ['membership', 'selection']
			}
		)

		return {
			data: {
				activeMembership: {
					id: membership.id,
					organization: membership.organization,
					role: membership.role,
					status: membership.status,
					selectedAt
				}
			},
			metadata: {}
		}
	}
}
