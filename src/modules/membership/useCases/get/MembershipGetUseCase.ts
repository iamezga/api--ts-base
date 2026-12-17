import { ForbiddenError, NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Membership } from '../../entities/Membership'
import { MembershipGetJobInterface } from './MembershipGetJobInterface'

/**
 * @class MembershipGetUseCase
 * @description Retrieves a single membership by ID, scoped to the actor's organization.
 * @permission membership.get
 */
export class MembershipGetUseCase extends UseCase<MembershipGetJobInterface> {
	static readonly permission: string = 'membership.get'

	constructor(container: DependencyContainer) {
		super(container)
	}

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: MembershipGetJobInterface
	): Promise<UseCaseResponseInterface<Membership>> {
		const { id } = job.getData()
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const membership = await this.container.repositoryManager
			.get('membership')
			.findById(id)
		if (!membership) {
			throw new NotFoundError(`Membership with ID '${id}' not found`)
		}

		if (membership.organization.id !== organizationId) {
			throw new ForbiddenError('Access to this membership is forbidden')
		}

		return {
			data: membership,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
