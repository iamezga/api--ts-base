import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { PaginatedResponse } from '@/types/pagination'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { normalizePagination } from '@/utils/pagination'
import { Permission } from '../../entities/Permission'
import { PermissionFilters } from '../../entities/PermissionFilters'
import { PermissionListJobInterface } from './PermissionListJobInterface'

export class PermissionListUseCase extends UseCase<PermissionListJobInterface> {
	static readonly permission = 'permission.list'

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: PermissionListJobInterface
	): Promise<UseCaseResponseInterface<PaginatedResponse<Permission>>> {
		const { page, limit, sortBy, sortOrder, active, key, moduleId } =
			job.getData()
		const filters: PermissionFilters = { active, key, moduleId }
		const data = await this.container.repositoryManager
			.get('permission')
			.findMany(
				filters,
				normalizePagination({ page, limit, sortBy, sortOrder })
			)
		return { data, metadata: { attempts: job.getAttempts() } }
	}
}
