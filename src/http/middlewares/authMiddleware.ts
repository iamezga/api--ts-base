import { getContainer } from '@/core/dependencyContainer'
import { AppError, HttpStatusCode, UnauthorizedError } from '@/errors'
import { DecodedUserToken } from '@/modules/auth/entities/AuthDataTypes'
import { SessionRepositoryInterface } from '@/modules/session'
import {
	SessionContext,
	SessionMetadata
} from '@/modules/session/entities/Session'
import { UserRepositoryInterface } from '@/modules/user'
import { AuthenticatedUser, UserStatus } from '@/modules/user/entities/User'
import { NextFunction, Request, Response } from 'express'
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken'

/**
 * @function authMiddleware
 * @description Middleware for user authentication. It validates a JWT from the request,
 * verifies the associated session in Redis, checks session/user validity,
 * and populates the Job with the authenticated user data.
 * @param {Request} req
 * @param {Response} res
 * @param {NextFunction} next
 */
export const authMiddleware = async (
	req: Request,
	res: Response,
	next: NextFunction
): Promise<void> => {
	try {
		const { job } = res.locals

		if (!req.requestData || !job) {
			throw new AppError(
				'`requestDataMiddleware` and `jobMiddleware` must run before `authMiddleware`',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		const token = req.requestData.token as string
		if (!token) {
			throw new UnauthorizedError('Authentication failed.')
		}

		const container = getContainer()
		const jwtSecret = container.config.get('jwt.secret')
		const sessionRepository: SessionRepositoryInterface =
			container.repositoryManager.get('session')
		const userRepository: UserRepositoryInterface =
			container.repositoryManager.get('user')

		const { userId, sessionId } = container.libs.jwt.verify(
			token,
			jwtSecret
		) as DecodedUserToken

		const sessionMetadata: SessionMetadata | null =
			await sessionRepository.getSessionMetadata(sessionId)

		if (!sessionMetadata) {
			throw new UnauthorizedError('Authentication failed.')
		}

		const now = Date.now()
		// Convert Redis values from seconds to milliseconds for comparison
		const maxInactiveTimeInMs = sessionMetadata.maxInactiveTime * 1000
		const maxSessionTimeInMs = sessionMetadata.maxSessionTime * 1000

		const sessionIsInactive =
			now - sessionMetadata.lastActivity > maxInactiveTimeInMs
		const sessionIsExpired =
			now - sessionMetadata.sessionStartTime > maxSessionTimeInMs

		if (sessionIsInactive || sessionIsExpired) {
			await sessionRepository.deleteSession(sessionId)
			throw new UnauthorizedError('Authentication failed.')
		}

		const sessionContext: SessionContext | null =
			await sessionRepository.getSessionContext(sessionId)
		if (!sessionContext) {
			await sessionRepository.deleteSession(sessionId)
			throw new UnauthorizedError('Authentication failed.')
		}

		const userStatus: UserStatus | null =
			await userRepository.findStatusById(userId)
		if (!userStatus || userStatus.status !== 'active' || userStatus.deletedAt) {
			await sessionRepository.deleteAllUserSessions(userId)
			throw new UnauthorizedError('Authentication failed.')
		}

		if (sessionContext.activeMembership?.id) {
			const membershipRepository = container.repositoryManager.get('membership')
			const membershipIsActive = await membershipRepository.isActiveById(
				sessionContext.activeMembership.id
			)
			if (!membershipIsActive) {
				// Only sessions whose active membership no longer resolves to an
				// active membership are invalidated; sessions pointing to other
				// still-active memberships are preserved.
				const staleMembershipId = sessionContext.activeMembership.id
				const sessionIds = await sessionRepository.getUserSessionIds(userId)
				for (const staleSessionId of sessionIds) {
					const staleContext =
						await sessionRepository.getSessionContext(staleSessionId)
					if (staleContext?.activeMembership?.id === staleMembershipId) {
						await sessionRepository.deleteSession(staleSessionId)
					}
				}
				throw new UnauthorizedError('Authentication failed.')
			}
		}

		const authenticatedUser: AuthenticatedUser = {
			id: sessionContext.user.id,
			// Profile fields come from the database (same row as `config`) so
			// self-service profile updates are visible on the next request
			// without rewriting the session snapshot.
			email: userStatus.email,
			name: userStatus.name,
			surname: userStatus.surname,
			status: userStatus.status,
			config: userStatus.config,
			lastLogin: userStatus.lastLogin,
			createdAt: userStatus.createdAt,
			updatedAt: userStatus.updatedAt,
			deletedAt: userStatus.deletedAt,
			memberships: (sessionContext.memberships || []).filter(
				membership => !membership.deletedAt
			),
			membership: sessionContext.activeMembership
				? {
						id: sessionContext.activeMembership.id,
						organization: sessionContext.activeMembership.organization,
						role: sessionContext.activeMembership.role,
						status: sessionContext.activeMembership.status,
						permissions: sessionContext.activeMembership?.permissions ?? {}
					}
				: undefined
		}

		job.setUser(authenticatedUser)

		// Store sessionId in job metadata for use in logout and other use cases
		job.updateMeta({ sessionId })

		// Update the 'lastActivity' in Redis to refresh the TTL
		await sessionRepository.updateLastActivity(
			sessionId,
			sessionMetadata.maxSessionTime
		)

		next()
	} catch (error: unknown) {
		if (
			error instanceof TokenExpiredError ||
			error instanceof JsonWebTokenError
		) {
			return next(new UnauthorizedError(`Authentication failed.`))
		}
		if (error instanceof UnauthorizedError) {
			return next(error)
		}
		return next(error)
	}
}
