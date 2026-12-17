import { UseCase } from '@/lib/UseCase'
import { AuthenticatedUser } from '@/modules/user/entities/User'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { AuthMeJobInterface } from './AuthMeJobInterface'

/**
 * @class AuthMeUseCase
 * @description Returns the currently authenticated user and their active membership.
 * No permission required — any authenticated user can call this endpoint.
 */
export class AuthMeUseCase extends UseCase<AuthMeJobInterface> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	public async run(
		job: AuthMeJobInterface
	): Promise<UseCaseResponseInterface<AuthenticatedUser>> {
		const user = job.getUser()
		return {
			data: user,
			metadata: {
				attempts: job.getAttempts()
			}
		}
	}
}
