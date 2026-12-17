import { NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Task } from '../../entities/Task'
import { TaskUpdateJobInterface } from './TaskUpdateJobInterface'

/**
 * @class TaskUpdateUseCase
 * @description Use case for updating an existing task within the organization.
 */
export class TaskUpdateUseCase extends UseCase<TaskUpdateJobInterface> {
	static readonly permission: string = 'task.update'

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
		job: TaskUpdateJobInterface
	): Promise<UseCaseResponseInterface<Task>> {
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const { id, ...data } = job.getData()
		const repository = this.container.repositoryManager.get('task')
		const existing = await repository.findById(id, organizationId)
		if (!existing) {
			throw new NotFoundError(`Task with ID '${id}' not found`)
		}

		const task = await repository.update(id, data, organizationId)

		return {
			data: task,
			metadata: {
				attempts: job.getAttempts(),
				message: 'Task updated successfully.'
			}
		}
	}
}
