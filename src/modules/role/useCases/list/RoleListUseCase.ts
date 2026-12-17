import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { PaginatedResponse } from '@/types/pagination'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { normalizePagination } from '@/utils/pagination'
import { Role } from '../../entities/Role'
import { RoleListJobInterface } from './RoleListJobInterface'

/**
 * @class RoleListUseCase
 * @description Returns a paginated list of roles scoped to the actor's organization.
 * @permission role.list
 */
export class RoleListUseCase extends UseCase<RoleListJobInterface> {
	static readonly permission: string = 'role.list'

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
		job: RoleListJobInterface
	): Promise<UseCaseResponseInterface<PaginatedResponse<Role>>> {
		const { page, limit, sortBy, sortOrder, name } = job.getData()
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const pagination = normalizePagination({ page, limit, sortBy, sortOrder })
		const filters = { organizationId, name }

		const result = await this.container.repositoryManager
			.get('role')
			.findMany(filters, pagination)

		return {
			data: result,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
