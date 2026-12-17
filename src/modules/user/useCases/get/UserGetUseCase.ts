import { NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { User } from '@/modules/user/entities/User'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { UserGetJobInterface } from './UserGetJobInterface'

/**
 * @class UserGetUseCase
 * @description Retrieves a single user by ID, scoped to the actor's organization.
 * @permission user.get
 */
export class UserGetUseCase extends UseCase<UserGetJobInterface> {
	static readonly permission: string = 'user.get'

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
		job: UserGetJobInterface
	): Promise<UseCaseResponseInterface<User>> {
		const { id } = job.getData()
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const user = await this.container.repositoryManager.get('user').findById(id)
		if (!user) {
			throw new NotFoundError(`User with ID '${id}' not found`)
		}

		return {
			data: user,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
