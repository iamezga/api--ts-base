import { AppError, HttpStatusCode } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { AuthSessionRevokeOthersJobInterface } from './AuthSessionRevokeOthersJobInterface'

export class AuthSessionRevokeOthersUseCase extends UseCase<AuthSessionRevokeOthersJobInterface> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	async run(
		job: AuthSessionRevokeOthersJobInterface
	): Promise<UseCaseResponseInterface<{ message: string }>> {
		const user = job.getUser()
		const currentSessionId = job.getMeta().sessionId
		if (!currentSessionId) {
			throw new AppError(
				'Session information not found',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		const sessionRepository = this.container.repositoryManager.get('session')
		await sessionRepository.deleteOtherUserSessions(user.id, currentSessionId)

		return {
			data: {
				message: 'Other sessions revoked'
			},
			metadata: {
				attempts: job.getAttempts(),
				currentSessionId
			}
		}
	}
}
