import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Task } from '../../entities/Task'
import { TaskCreateJobInterface } from './TaskCreateJobInterface'

/**
 * @class TaskCreateUseCase
 * @description Use case for creating a new task within the active organization.
 */
export class TaskCreateUseCase extends UseCase<TaskCreateJobInterface> {
	static readonly permission: string = 'task.create'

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
		job: TaskCreateJobInterface
	): Promise<UseCaseResponseInterface<Task>> {
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const data = job.getData()
		const task = await this.container.repositoryManager.get('task').create({
			...data,
			organizationId
		})

		return {
			data: task,
			metadata: {
				attempts: job.getAttempts(),
				message: 'Task created successfully.'
			}
		}
	}
}
