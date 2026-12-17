import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { User } from '@/modules/user/entities/User'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { PaginatedResponse } from '@/types/pagination'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { normalizePagination } from '@/utils/pagination'
import { UserListJobInterface } from './UserListJobInterface'

/**
 * @class UserListUseCase
 * @description Returns a paginated list of users scoped to the actor's organization.
 * @permission user.list
 */
export class UserListUseCase extends UseCase<UserListJobInterface> {
	static readonly permission: string = 'user.list'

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
		job: UserListJobInterface
	): Promise<UseCaseResponseInterface<PaginatedResponse<User>>> {
		const { page, limit, sortBy, sortOrder, email, status } = job.getData()
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const pagination = normalizePagination({ page, limit, sortBy, sortOrder })
		const filters = { organizationId, email, status }

		const result = await this.container.repositoryManager
			.get('user')
			.findMany(filters, pagination)

		return {
			data: result,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
