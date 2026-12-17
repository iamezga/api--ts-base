import { NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { TaskDeleteJobInterface } from './TaskDeleteJobInterface'

/**
 * @class TaskDeleteUseCase
 * @description Use case for deleting a task within the active organization.
 */
export class TaskDeleteUseCase extends UseCase<TaskDeleteJobInterface> {
	static readonly permission: string = 'task.delete'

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
		job: TaskDeleteJobInterface
	): Promise<UseCaseResponseInterface<{ deleted: boolean }>> {
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const { id } = job.getData()
		const repository = this.container.repositoryManager.get('task')
		const existing = await repository.findById(id, organizationId)
		if (!existing) {
			throw new NotFoundError(`Task with ID '${id}' not found`)
		}

		const deleted = await repository.delete(id, organizationId)
		return {
			data: { deleted },
			metadata: {
				attempts: job.getAttempts(),
				message: 'Task deleted successfully.'
			}
		}
	}
}
