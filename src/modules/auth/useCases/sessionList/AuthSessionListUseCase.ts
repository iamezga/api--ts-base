import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import {
	AuthSessionListItem,
	AuthSessionListJobInterface
} from './AuthSessionListJobInterface'

export class AuthSessionListUseCase extends UseCase<AuthSessionListJobInterface> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	async run(
		job: AuthSessionListJobInterface
	): Promise<UseCaseResponseInterface<AuthSessionListItem[]>> {
		const user = job.getUser()
		const currentSessionId = job.getMeta().sessionId
		const sessionRepository = this.container.repositoryManager.get('session')
		const sessionIds = await sessionRepository.getUserSessionIds(user.id)
		const sessions = await Promise.all(
			sessionIds.map(async sessionId => {
				const metadata = await sessionRepository.getSessionMetadata(sessionId)
				if (!metadata || metadata.userId !== user.id) return null

				return {
					sessionId: metadata.sessionId,
					isCurrent: metadata.sessionId === currentSessionId,
					sessionStartTime: metadata.sessionStartTime,
					lastActivity: metadata.lastActivity,
					maxSessionTime: metadata.maxSessionTime,
					maxInactiveTime: metadata.maxInactiveTime,
					...(metadata.ip ? { ip: metadata.ip } : {}),
					...(metadata.userAgent ? { userAgent: metadata.userAgent } : {})
				} satisfies AuthSessionListItem
			})
		)

		const validSessions = sessions.filter(
			(session): session is AuthSessionListItem => session !== null
		)

		return {
			data: validSessions,
			metadata: {
				attempts: job.getAttempts(),
				sessionCount: validSessions.length
			}
		}
	}
}
