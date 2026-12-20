import { AppError, BadRequestError, HttpStatusCode } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import {
	SessionContext,
	SessionMetadataInput
} from '@/modules/session/entities/Session'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import {
	JwtUserPayload,
	LoginOutput,
	UserLoginDetails
} from '../../entities/AuthDataTypes'
import {
	buildRefreshCookie,
	generateRefreshToken,
	hashRefreshToken
} from '@/utils/refreshToken'
import { getTimeInSeconds } from '@/utils/getTimeInSeconds'
import { AuthLoginJobInterface } from './AuthLoginJobInterface'

/**
 * @class AuthLoginUseCase
 * @description Login use case: authenticates, creates a session in Redis, and returns a small JWT token (userId, sessionId, exp). The full context (memberships, etc.) is stored in the session, not in the token.
 */
export class AuthLoginUseCase extends UseCase<AuthLoginJobInterface> {
	static readonly permission: string = 'auth.login'

	constructor(container: DependencyContainer) {
		super(container)
	}

	/**
	 * No permission validation needed for login, but we keep the method to comply with the interface
	 * and for potential future use (e.g., rate limiting based on user context).
	 *
	 * @param {JobInterface} job - The job object containing the user context and request metadata.
	 * @param {DependencyContainer} container - The application's dependency container.
	 * @returns {Promise<UseCasePermissionValidationData>} A promise that resolves to the schema and data for validation.
	 * @throws {UnauthorizedError} If timezones condition is enabled but X-Timezone header is missing.
	 */
	static async getPermissionValidationData(
		_job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return { schema: {}, data: {} }
	}

	/**
	 * Authenticates user and password, creates session, and returns JWT token and basic user data.
	 * @param {AuthLoginJobInterface} job - The job with credentials.
	 * @returns {Promise<{ data: LoginOutput, metadata: any }>} Token and basic user data.
	 */
	public async run(
		job: AuthLoginJobInterface
	): Promise<UseCaseResponseInterface<LoginOutput>> {
		const { email, password } = job.getData()
		const userRepository = this.container.repositoryManager.get('user')
		const sessionRepository = this.container.repositoryManager.get('session')

		const rawUserAuthDetails =
			await userRepository.findUserAuthDetailsByEmail(email)
		if (!rawUserAuthDetails || rawUserAuthDetails.deletedAt) {
			throw new BadRequestError('Incorrect credentials', [
				{
					field: 'credentials',
					message: 'Incorrect credentials',
					type: 'incorrectCredentials'
				}
			])
		}
		if (rawUserAuthDetails.status === 'invited') {
			throw new BadRequestError('Incorrect credentials', [
				{
					field: 'credentials',
					message: 'Incorrect credentials',
					type: 'incorrectCredentials'
				}
			])
		}
		const passwordMatch = await this.container.libs.argon2.verify(
			rawUserAuthDetails.passwordHash,
			password
		)
		if (!passwordMatch) {
			throw new BadRequestError('Incorrect credentials', [
				{
					field: 'credentials',
					message: 'Incorrect credentials',
					type: 'incorrectCredentials'
				}
			])
		}
		const currentTime = new Date()

		// Auto-select a default active membership (owned memberships first) so the
		// session starts with a resolved permission set instead of an empty one.
		const defaultMembership = (rawUserAuthDetails.memberships || [])
			.filter(m => m.status === 'active' && !m.deletedAt)
			.sort((a, b) => Number(b.isOwner) - Number(a.isOwner))[0]

		const activeMembership = defaultMembership
			? {
					id: defaultMembership.id,
					organization: defaultMembership.organization,
					role: defaultMembership.role,
					status: defaultMembership.status,
					permissions: await this.container.repositoryManager
						.get('membership')
						.getPermissions(defaultMembership.id),
					selectedAt: currentTime.getTime()
				}
			: null

		const sessionContext: SessionContext = {
			user: {
				id: rawUserAuthDetails.id,
				email: rawUserAuthDetails.email,
				name: rawUserAuthDetails.name,
				surname: rawUserAuthDetails.surname,
				status: rawUserAuthDetails.status,
				config: rawUserAuthDetails.config || {},
				lastLogin: currentTime
			},
			memberships: rawUserAuthDetails.memberships || [],
			activeMembership
		}

		const sessionMetadata: SessionMetadataInput = {
			userId: rawUserAuthDetails.id,
			sessionStartTime: currentTime.getTime(),
			lastActivity: currentTime.getTime(),
			maxSessionTime: 0,
			maxInactiveTime: 0,
			ip: job.getMeta().ip,
			userAgent: job.getMeta().userAgent
		}
		const jwtExpiresInSeconds = getTimeInSeconds(
			this.container.config.get('jwt.expiresIn') as string
		)
		const sessionTTL = jwtExpiresInSeconds
		sessionMetadata.maxSessionTime = sessionTTL
		sessionMetadata.maxInactiveTime = sessionTTL

		// Refresh token: opaque value delivered via httpOnly cookie; only its
		// SHA-256 hash is persisted inside the session record.
		const refreshToken = generateRefreshToken()
		sessionMetadata.refreshTokenHash = hashRefreshToken(refreshToken)

		const sessionId = await sessionRepository.createSession(
			rawUserAuthDetails.id,
			sessionMetadata,
			sessionContext,
			sessionTTL
		)
		if (!sessionId) {
			throw new AppError(
				'Could not create user session in Redis.',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}
		// Record the successful authentication. lastLogin is telemetry: a failed
		// write must never break the login flow.
		try {
			await userRepository.updateLastLogin(rawUserAuthDetails.id, currentTime)
		} catch (error) {
			this.container.logger.warn(
				{ err: error, userId: rawUserAuthDetails.id },
				'Failed to record lastLogin after session creation'
			)
		}
		const jwtPayload: JwtUserPayload = {
			userId: rawUserAuthDetails.id,
			sessionId
		}
		const accessExpiresIn = getTimeInSeconds(
			this.container.config.get('jwt.accessExpiresIn') as string
		)
		const token = this.container.libs.jwt.sign(
			jwtPayload,
			this.container.config.get('jwt.secret'),
			{ expiresIn: accessExpiresIn }
		)

		// Hydrate Job context as authenticated flow so downstream middleware audits
		// can use actor/session information consistently in this special login path.
		job.setUser({
			id: rawUserAuthDetails.id,
			email: rawUserAuthDetails.email,
			name: rawUserAuthDetails.name,
			surname: rawUserAuthDetails.surname,
			status: rawUserAuthDetails.status,
			config: rawUserAuthDetails.config || {},
			lastLogin: currentTime,
			createdAt: rawUserAuthDetails.createdAt,
			updatedAt: rawUserAuthDetails.updatedAt,
			deletedAt: rawUserAuthDetails.deletedAt,
			memberships: rawUserAuthDetails.memberships || [],
			membership: activeMembership
				? {
						id: activeMembership.id,
						organization: activeMembership.organization,
						role: activeMembership.role,
						status: activeMembership.status,
						permissions: activeMembership.permissions
					}
				: undefined
		})
		job.updateMeta({ sessionId })

		const meta = job.getMeta()
		await this.container.services.auditService.record(
			'auth.login',
			job,
			'session',
			sessionId,
			{ userAgent: meta.userAgent, loggedAt: currentTime },
			{
				userId: rawUserAuthDetails.id,
				userEmail: rawUserAuthDetails.email,
				sessionId
			}
		)
		const userForOutput: UserLoginDetails = {
			id: rawUserAuthDetails.id,
			email: rawUserAuthDetails.email,
			name: rawUserAuthDetails.name,
			surname: rawUserAuthDetails.surname,
			status: rawUserAuthDetails.status,
			memberships: rawUserAuthDetails.memberships || [],
			config: rawUserAuthDetails.config || {}
		}

		return {
			data: {
				token,
				expiresIn: accessExpiresIn,
				user: userForOutput
			},
			cookies: [buildRefreshCookie(sessionId, refreshToken, sessionTTL)],
			metadata: {
				attempts: job.getAttempts(),
				message: 'Login successful.'
			}
		}
	}
}
