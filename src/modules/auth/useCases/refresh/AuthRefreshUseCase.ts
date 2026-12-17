import { UnauthorizedError } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { JwtUserPayload } from '@/modules/auth/entities/AuthDataTypes'
import { UserRepositoryInterface } from '@/modules/user'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import {
	buildRefreshCookie,
	generateRefreshToken,
	hashRefreshToken,
	parseRefreshCookieValue,
	REFRESH_COOKIE_NAME,
	refreshTokenHashEquals
} from '@/utils/refreshToken'
import { getTimeInSeconds } from '@/utils/getTimeInSeconds'
import { AuthRefreshJobInterface } from './AuthRefreshJobInterface'

/**
 * @class AuthRefreshUseCase
 * @description Exchanges a valid refresh-token cookie for a new short-lived
 * access JWT and rotates the refresh token (refresh-token rotation).
 *
 * Flow:
 * 1. Read `refresh_token` cookie (`{sessionId}.{token}`) from job metadata
 * 2. Load session metadata and compare SHA-256 hashes in constant time
 * 3. On mismatch (stale/forged/replayed token): revoke the whole session
 *    (reuse detection — the legitimate client is forced to re-login)
 * 4. On match: rotate the stored hash, slide session activity, issue a new
 *    access JWT and set the new refresh cookie on the response
 *
 * Security notes:
 * - The refresh token never appears in the response body — httpOnly cookie only
 * - Only the token hash is persisted (in the Redis session record)
 * - Session lifetime (`jwt.expiresIn`) bounds both refresh validity and TTL
 */
export class AuthRefreshUseCase extends UseCase<AuthRefreshJobInterface> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	/**
	 * Public use case — the refresh cookie itself is the credential.
	 * Kept for interface compliance; declares no permission schema.
	 */
	static async getPermissionValidationData(
		_job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return { schema: {}, data: {} }
	}

	async run(job: AuthRefreshJobInterface): Promise<
		UseCaseResponseInterface<{
			token: string
			tokenType: string
			expiresIn: number
		}>
	> {
		const parsed = parseRefreshCookieValue(
			job.getMeta().cookies?.[REFRESH_COOKIE_NAME]
		)
		if (!parsed) {
			throw new UnauthorizedError('Invalid refresh token')
		}

		const sessionRepository = this.container.repositoryManager.get('session')
		const sessionMetadata = await sessionRepository.getSessionMetadata(
			parsed.sessionId
		)

		if (!sessionMetadata?.refreshTokenHash) {
			throw new UnauthorizedError('Invalid refresh token')
		}

		const presentedHash = hashRefreshToken(parsed.token)
		if (
			!refreshTokenHashEquals(presentedHash, sessionMetadata.refreshTokenHash)
		) {
			// Reuse/theft signal: an old or forged token was presented for a
			// session whose hash has already rotated. Revoke the session.
			await sessionRepository.deleteSession(parsed.sessionId)
			throw new UnauthorizedError('Session revoked. Please log in again.')
		}

		const userRepository: UserRepositoryInterface =
			this.container.repositoryManager.get('user')
		const userStatus = await userRepository.findStatusById(
			sessionMetadata.userId
		)
		if (!userStatus || userStatus.status !== 'active' || userStatus.deletedAt) {
			// The session outlived its user (e.g. the account was deleted or the
			// database was reset). Revoke it instead of minting dead tokens.
			await sessionRepository.deleteSession(parsed.sessionId)
			throw new UnauthorizedError('Invalid refresh token')
		}

		const sessionTTL = getTimeInSeconds(
			this.container.config.get('jwt.expiresIn') as string
		)
		const accessExpiresIn = getTimeInSeconds(
			this.container.config.get('jwt.accessExpiresIn') as string
		)

		const newRefreshToken = generateRefreshToken()
		await sessionRepository.updateRefreshTokenHash(
			parsed.sessionId,
			hashRefreshToken(newRefreshToken),
			sessionTTL
		)
		await sessionRepository.updateLastActivity(parsed.sessionId, sessionTTL)

		const jwtPayload: JwtUserPayload = {
			userId: sessionMetadata.userId,
			sessionId: parsed.sessionId
		}
		const accessToken = this.container.libs.jwt.sign(
			jwtPayload,
			this.container.config.get('jwt.secret'),
			{ expiresIn: accessExpiresIn }
		)

		return {
			data: {
				token: accessToken,
				tokenType: 'Bearer',
				expiresIn: accessExpiresIn
			},
			cookies: [
				buildRefreshCookie(parsed.sessionId, newRefreshToken, sessionTTL)
			],
			metadata: {
				attempts: job.getAttempts(),
				message: 'Token refreshed.'
			}
		}
	}
}
