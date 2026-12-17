import { NotFoundError } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Module } from '../../entities/Module'
import { ModuleGetJobInterface } from './ModuleGetJobInterface'

export class ModuleGetUseCase extends UseCase<ModuleGetJobInterface> {
	static readonly permission = 'module.get'

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: ModuleGetJobInterface
	): Promise<UseCaseResponseInterface<Module>> {
		const { id } = job.getData()
		const module = await this.container.repositoryManager
			.get('module')
			.findById(id)
		if (!module) {
			throw new NotFoundError(`Module with ID '${id}' not found`)
		}

		return { data: module, metadata: { attempts: job.getAttempts() } }
	}
}
