import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { PaginatedResponse } from '@/types/pagination'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { normalizePagination } from '@/utils/pagination'
import { Membership } from '../../entities/Membership'
import { MembershipListJobInterface } from './MembershipListJobInterface'

/**
 * @class MembershipListUseCase
 * @description Returns a paginated list of memberships scoped to the actor's organization.
 * @permission membership.list
 */
export class MembershipListUseCase extends UseCase<MembershipListJobInterface> {
	static readonly permission: string = 'membership.list'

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
		job: MembershipListJobInterface
	): Promise<UseCaseResponseInterface<PaginatedResponse<Membership>>> {
		const { page, limit, sortBy, sortOrder, userId, roleId, status } =
			job.getData()
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const pagination = normalizePagination({ page, limit, sortBy, sortOrder })
		const filters = { organizationId, userId, roleId, status }

		const result = await this.container.repositoryManager
			.get('membership')
			.findMany(filters, pagination)

		return {
			data: result,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
