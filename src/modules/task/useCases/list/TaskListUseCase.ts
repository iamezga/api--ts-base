import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { Task } from '@/modules/task/entities/Task'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { PaginatedResponse } from '@/types/pagination'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { normalizePagination } from '@/utils/pagination'
import { TaskListJobInterface } from './TaskListJobInterface'

/**
 * @class TaskListUseCase
 * @description Use case for listing tasks within the active organization.
 */
export class TaskListUseCase extends UseCase<TaskListJobInterface> {
	static readonly permission: string = 'task.list'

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
		job: TaskListJobInterface
	): Promise<UseCaseResponseInterface<PaginatedResponse<Task>>> {
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const { page, limit, sortBy, sortOrder, title, status } = job.getData()
		const pagination = normalizePagination(
			{ page, limit, sortBy, sortOrder },
			'createdAt'
		)
		const result = await this.container.repositoryManager
			.get('task')
			.findMany({ organizationId, title, status }, pagination)

		return {
			data: result,
			metadata: { attempts: job.getAttempts() }
		}
	}
}
