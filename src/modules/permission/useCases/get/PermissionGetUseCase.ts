import { NotFoundError } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Permission } from '../../entities/Permission'
import { PermissionGetJobInterface } from './PermissionGetJobInterface'

export class PermissionGetUseCase extends UseCase<PermissionGetJobInterface> {
	static readonly permission = 'permission.get'

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: PermissionGetJobInterface
	): Promise<UseCaseResponseInterface<Permission>> {
		const { id } = job.getData()
		const permission = await this.container.repositoryManager
			.get('permission')
			.findById(id)
		if (!permission)
			throw new NotFoundError(`Permission with ID '${id}' not found`)
		return { data: permission, metadata: { attempts: job.getAttempts() } }
	}
}
