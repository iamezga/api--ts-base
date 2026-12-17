import { NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Organization } from '../../entities/Organization'
import { OrganizationGetJobInterface } from './OrganizationGetJobInterface'

/**
 * @class OrganizationGetUseCase
 * @description Retrieves a single organization by ID, scoped to the actor's organization.
 * @permission organization.get
 */
export class OrganizationGetUseCase extends UseCase<OrganizationGetJobInterface> {
	static readonly permission: string = 'organization.get'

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
		job: OrganizationGetJobInterface
	): Promise<UseCaseResponseInterface<Organization>> {
		const { id } = job.getData()
		assertTenantScope(job, id)

		const org = await this.container.repositoryManager
			.get('organization')
			.findById(id)
		if (!org) {
			throw new NotFoundError(`Organization with ID '${id}' not found`)
		}

		return {
			data: org,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
