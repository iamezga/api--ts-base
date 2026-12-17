import { UseCase } from '@/lib/UseCase'
import {
	AuthenticatedUser,
	UserUpdateInput
} from '@/modules/user/entities/User'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { AuthProfileUpdateJobInterface } from './AuthProfileUpdateJobInterface'

/**
 * @class AuthProfileUpdateUseCase
 * @description Updates the authenticated user's own profile fields
 * (`name`, `surname`, `config`).
 *
 * Self-service endpoint: scoped to `job.getUser()`, no RBAC permission,
 * no module guard and no tenant scope — profile settings must work in any
 * membership context. `config` is merged
 * shallowly over the stored config so callers can update a single section
 * (e.g. `theme`) without resending the whole object.
 */
export class AuthProfileUpdateUseCase extends UseCase<
	AuthProfileUpdateJobInterface,
	UseCaseResponseInterface<AuthenticatedUser>
> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	public async run(
		job: AuthProfileUpdateJobInterface
	): Promise<UseCaseResponseInterface<AuthenticatedUser>> {
		const user = job.getUser()
		const { name, surname, config } = job.getData()

		const updateFields: UserUpdateInput = {}
		if (name !== undefined) updateFields.name = name
		if (surname !== undefined) updateFields.surname = surname
		if (config !== undefined) {
			updateFields.config = { ...(user.config ?? {}), ...config }
		}

		if (Object.keys(updateFields).length === 0) {
			return {
				data: user,
				metadata: {
					attempts: job.getAttempts(),
					message: 'No profile fields to update.'
				}
			}
		}

		const updated = await this.container.repositoryManager
			.get('user')
			.update(user.id, updateFields)

		return {
			data: { ...user, ...updated },
			metadata: {
				attempts: job.getAttempts(),
				message: 'Profile updated successfully.'
			}
		}
	}
}
