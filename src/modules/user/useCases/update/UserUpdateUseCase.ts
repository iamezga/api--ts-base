import { BadRequestError, NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { User } from '@/modules/user/entities/User'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { UserUpdateJobInterface } from './UserUpdateJobInterface'

/**
 * @class UserUpdateUseCase
 * @description Updates an existing user's profile data.
 * @permission user.update
 */
export class UserUpdateUseCase extends UseCase<UserUpdateJobInterface> {
	static readonly permission: string = 'user.update'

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
		job: UserUpdateJobInterface
	): Promise<UseCaseResponseInterface<User>> {
		const { id, ...updateFields } = job.getData()
		const organizationId = job.getUser().membership!.organization.id
		assertTenantScope(job, organizationId)

		const userRepo = this.container.repositoryManager.get('user')

		const existing = await userRepo.findById(id)
		if (!existing) {
			throw new NotFoundError(`User with ID '${id}' not found`)
		}

		if (updateFields.email && updateFields.email !== existing.email) {
			const taken = await userRepo.findByEmail(updateFields.email)
			if (taken) {
				throw new BadRequestError('Email already in use')
			}
		}

		const updated = await userRepo.update(id, updateFields)

		return {
			data: updated,
			metadata: {
				attempts: job.getAttempts(),
				message: 'User updated successfully.'
			}
		}
	}
}
