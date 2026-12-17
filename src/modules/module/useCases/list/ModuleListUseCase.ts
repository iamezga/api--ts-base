import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { PaginatedResponse } from '@/types/pagination'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { normalizePagination } from '@/utils/pagination'
import { Module } from '../../entities/Module'
import { ModuleFilters } from '../../entities/ModuleFilters'
import { ModuleListJobInterface } from './ModuleListJobInterface'

export class ModuleListUseCase extends UseCase<ModuleListJobInterface> {
	static readonly permission = 'module.list'

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: ModuleListJobInterface
	): Promise<UseCaseResponseInterface<PaginatedResponse<Module>>> {
		const { page, limit, sortBy, sortOrder, active, key } = job.getData()
		const filters: ModuleFilters = { active, key }
		const data = await this.container.repositoryManager
			.get('module')
			.findMany(
				filters,
				normalizePagination({ page, limit, sortBy, sortOrder })
			)

		return { data, metadata: { attempts: job.getAttempts() } }
	}
}
