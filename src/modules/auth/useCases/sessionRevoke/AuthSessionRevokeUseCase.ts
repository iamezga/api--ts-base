import { NotFoundError } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { AuthSessionRevokeJobInterface } from './AuthSessionRevokeJobInterface'

export class AuthSessionRevokeUseCase extends UseCase<AuthSessionRevokeJobInterface> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	async run(
		job: AuthSessionRevokeJobInterface
	): Promise<UseCaseResponseInterface<{ message: string }>> {
		const user = job.getUser()
		const { sessionId } = job.getData()
		const sessionRepository = this.container.repositoryManager.get('session')
		const metadata = await sessionRepository.getSessionMetadata(sessionId)

		if (!metadata || metadata.userId !== user.id) {
			throw new NotFoundError(`Session '${sessionId}' not found`)
		}

		await sessionRepository.deleteSession(sessionId)

		return {
			data: {
				message: 'Session revoked'
			},
			metadata: {
				attempts: job.getAttempts(),
				sessionId
			}
		}
	}
}
