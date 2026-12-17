import { NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Role } from '../../entities/Role'
import { RoleGetJobInterface } from './RoleGetJobInterface'

/**
 * @class RoleGetUseCase
 * @description Retrieves a single role by ID, scoped to the actor's organization.
 * @permission role.get
 */
export class RoleGetUseCase extends UseCase<RoleGetJobInterface> {
	static readonly permission: string = 'role.get'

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
		job: RoleGetJobInterface
	): Promise<UseCaseResponseInterface<Role>> {
		const { id } = job.getData()
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const role = await this.container.repositoryManager
			.get('role')
			.findById(id, organizationId)
		if (!role) {
			throw new NotFoundError(`Role with ID '${id}' not found`)
		}

		return {
			data: role,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
