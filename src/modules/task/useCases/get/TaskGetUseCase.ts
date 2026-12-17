import { NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Task } from '../../entities/Task'
import { TaskGetJobInterface } from './TaskGetJobInterface'

export class TaskGetUseCase extends UseCase<TaskGetJobInterface> {
	static readonly permission: string = 'task.get'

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
		job: TaskGetJobInterface
	): Promise<UseCaseResponseInterface<Task>> {
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const { id } = job.getData()
		const task = await this.container.repositoryManager
			.get('task')
			.findById(id, organizationId)
		if (!task) {
			throw new NotFoundError(`Task with ID '${id}' not found`)
		}

		return {
			data: task,
			metadata: {
				attempts: job.getAttempts(),
				message: 'Task retrieved successfully.'
			}
		}
	}
}
