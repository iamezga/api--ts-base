import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { UseCase } from '@/lib/UseCase'
import { PasswordRecoveryTokenRepositoryInterface } from '@/modules/auth/entities/PasswordRecoveryTokenRepositoryInterface'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { AuthPasswordRecoveryRequestJobInterface } from './AuthPasswordRecoveryRequestJobInterface'

/**
 * @class AuthPasswordRecoveryRequestUseCase
 * @description Handles password recovery request by generating a secure token
 * and sending recovery email to the user.
 *
 * Use Case Flow:
 * 1. Validate email and organization
 * 2. Check if user exists and is active
 * 3. Generate secure token and store in Redis with expiry
 * 4. Dispatch email sending to background queue
 * 5. Return generic success message (prevent enumeration)
 *
 * Security Notes:
 * - Always return success message to prevent email enumeration
 * - Token is securely generated and stored with expiry
 * - Email sending is dispatched to background queue for reliability
 * - Logs important events for monitoring and security auditing
 *
 * @permission Public (no authentication required)
 */
export class AuthPasswordRecoveryRequestUseCase extends UseCase<AuthPasswordRecoveryRequestJobInterface> {
	static readonly permission: string | undefined = undefined // Public use case

	// Recovery token configuration
	private static readonly TOKEN_EXPIRY_SECONDS = 900 // 15 minutes

	constructor(container: DependencyContainer) {
		super(container)
	}

	/**
	 * No permission validation needed for public use case.
	 */
	static async getPermissionValidationData(
		_job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return {
			data: {},
			schema: {}
		}
	}

	async run(
		job: AuthPasswordRecoveryRequestJobInterface
	): Promise<UseCaseResponseInterface<{ message: string }>> {
		const { email, organization } = job.getData()

		try {
			const userRepository = this.container.repositoryManager.get('user')
			const organizationRepository =
				this.container.repositoryManager.get('organization')

			const organizationRecord =
				await organizationRepository.findBySlug(organization)

			// If organization doesn't exist, still return success (security: prevent enumeration)
			if (!organizationRecord) {
				job.logger.warn(
					{ organization },
					'Password recovery attempted for invalid organization'
				)
				return {
					data: {
						message:
							'If an account with that email exists, we have sent a password recovery link.'
					},
					metadata: {
						attempts: job.getAttempts()
					}
				}
			}

			const user = await userRepository.findByEmail(email)

			if (user && user.status === 'active' && !user.deletedAt) {
				const passwordRecoveryTokenRepository: PasswordRecoveryTokenRepositoryInterface =
					this.container.repositoryManager.get('passwordRecoveryToken')

				const token = await passwordRecoveryTokenRepository.createToken(
					user.id,
					AuthPasswordRecoveryRequestUseCase.TOKEN_EXPIRY_SECONDS
				)

				job.logger.debug(
					{ userId: user.id, tokenLength: token.length },
					'Password recovery token created'
				)

				const config = this.container.config
				const recoveryUrl = `${config.get(
					'front.url'
				)}/auth/password-reset?token=${token}`

				job.setData({
					name: user.name,
					resetLink: recoveryUrl,
					expiresIn: '15 minutes'
				})

				await this.container.services.jobService.dispatchUseCase(
					'emails',
					STABLE_USE_CASE_IDS.auth.sendPasswordResetEmail,
					job,
					{
						priority: 10, // High priority for password reset emails
						attempts: 5 // More attempts for critical emails
					}
				)
			} else {
				// Don't reveal this information - log it securely
				job.logger.warn(
					{ email, userExists: !!user, userStatus: user?.status },
					'Password recovery requested for non-existent or inactive user'
				)
			}
		} catch (error) {
			// Log error but don't expose it to user (security)
			job.logger.error(
				{ error, email },
				'Error during password recovery request'
			)
		}

		// Always return success to prevent email enumeration
		return {
			data: {
				message:
					'If the email exists in our system, a recovery link has been sent.'
			},
			metadata: {
				requestedAt: new Date().toISOString()
			}
		}
	}
}
