import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { BadRequestError } from '@/errors'
import { Job } from '@/lib/Job'
import { UseCase } from '@/lib/UseCase'
import { PasswordRecoveryTokenRepositoryInterface } from '@/modules/auth/entities/PasswordRecoveryTokenRepositoryInterface'
import { PASSWORD_RESET_STEP_NAMES, SAGA_TYPES } from '@/modules/saga/sagaTypes'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { AuthPasswordResetJobInterface } from './AuthPasswordResetJobInterface'

/**
 * @class AuthPasswordResetUseCase
 * @description Resets user password using a valid recovery token.
 *
 * Use Case Flow:
 * 1. Validate token and new password
 * 2. Verify token exists and get associated user ID
 * 3. Check user is active and not deleted
 * 4. Hash new password and update user record
 * 5. Delete used token (enforce one-time use)
 * 6. Invalidate all user sessions (force re-login)
 * 7. Dispatch confirmation email to background queue
 * 8. Return success message
 *
 * Security Notes:
 * - Token is one-time use and securely generated
 * - All user sessions are invalidated after password reset
 * - Confirmation email is sent to user for security awareness
 * - Logs important events for monitoring and auditing
 *
 *
 * @permission Public (no authentication required)
 */
export class AuthPasswordResetUseCase extends UseCase<AuthPasswordResetJobInterface> {
	static readonly permission: string | undefined = undefined // Public use case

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
		job: AuthPasswordResetJobInterface
	): Promise<UseCaseResponseInterface<{ message: string }>> {
		const { token, password } = job.getData()

		const passwordRecoveryTokenRepository: PasswordRecoveryTokenRepositoryInterface =
			this.container.repositoryManager.get('passwordRecoveryToken')
		const userId =
			await passwordRecoveryTokenRepository.verifyAndGetUserId(token)

		if (!userId) {
			throw new BadRequestError('Invalid or expired recovery token', [
				{
					field: 'token',
					message: 'The recovery token is invalid or has expired',
					type: 'invalidToken'
				}
			])
		}

		const userRepository = this.container.repositoryManager.get('user')
		const sessionRepository = this.container.repositoryManager.get('session')

		const user = await userRepository.findById(userId)

		if (!user || user.status != 'active' || user.deletedAt) {
			throw new BadRequestError('User account is not active', [
				{
					field: 'token',
					message: 'The user account associated with this token is not active.',
					type: 'inactiveUser'
				}
			])
		}

		const userAuthDetails = await userRepository.findUserAuthDetailsByEmail(
			user.email
		)

		if (!userAuthDetails || userAuthDetails.deletedAt) {
			throw new BadRequestError('User account is not active', [
				{
					field: 'token',
					message: 'The user account associated with this token is not active.',
					type: 'inactiveUser'
				}
			])
		}

		const isPasswordReuse = await this.container.libs.argon2.verify(
			userAuthDetails.passwordHash,
			password
		)

		if (isPasswordReuse) {
			throw new BadRequestError(
				'New password must be different from your current password',
				[
					{
						field: 'password',
						message:
							'New password must be different from your current password.',
						type: 'passwordReuse'
					}
				]
			)
		}

		const passwordHash = await this.container.libs.argon2.hash(password)

		const sagaRepository = this.container.repositoryManager.get('saga')
		const saga =
			await this.container.services.transactionRunner.withTransaction(
				async transaction => {
					const createdSaga = await sagaRepository.create(
						{
							type: SAGA_TYPES.authPasswordReset,
							status: 'pending',
							context: { userId, email: user.email },
							steps: [
								{
									name: PASSWORD_RESET_STEP_NAMES.updatePassword,
									status: 'completed',
									payload: { userId }
								},
								{
									name: PASSWORD_RESET_STEP_NAMES.consumeRecoveryTokens,
									status: 'pending',
									payload: { userId }
								},
								{
									name: PASSWORD_RESET_STEP_NAMES.revokeSessions,
									status: 'pending',
									payload: { userId }
								},
								{
									name: PASSWORD_RESET_STEP_NAMES.sendConfirmation,
									status: 'pending',
									payload: { userId }
								}
							]
						},
						transaction
					)
					await userRepository.update(userId, { passwordHash }, transaction)
					return createdSaga
				}
			)

		let recoveryPending = false

		try {
			await passwordRecoveryTokenRepository.deleteToken(token)
			await passwordRecoveryTokenRepository.deleteAllUserTokens(userId)
			await sagaRepository.updateStepStatus(
				saga.id,
				PASSWORD_RESET_STEP_NAMES.consumeRecoveryTokens,
				{
					status: 'completed',
					payload: { userId },
					attempts: 1
				}
			)
		} catch (error) {
			recoveryPending = true
			await this.markPasswordResetStepFailed(
				saga.id,
				PASSWORD_RESET_STEP_NAMES.consumeRecoveryTokens,
				error
			)
		}

		try {
			await sessionRepository.deleteAllUserSessions(userId)
			await sagaRepository.updateStepStatus(
				saga.id,
				PASSWORD_RESET_STEP_NAMES.revokeSessions,
				{
					status: 'completed',
					payload: { userId },
					attempts: 1
				}
			)
		} catch (error) {
			recoveryPending = true
			await this.markPasswordResetStepFailed(
				saga.id,
				PASSWORD_RESET_STEP_NAMES.revokeSessions,
				error
			)
		}

		try {
			const confirmationJob = new Job({
				id: job.getId(),
				attempts: job.getAttempts(),
				logger: job.logger
			})
			confirmationJob.setData({
				email: user.email,
				name: user.name
			})
			await this.container.services.jobService.dispatchUseCase(
				'emails',
				STABLE_USE_CASE_IDS.auth.sendPasswordResetConfirmationEmail,
				confirmationJob,
				{
					priority: 8,
					attempts: 5
				}
			)
			await sagaRepository.updateStepStatus(
				saga.id,
				PASSWORD_RESET_STEP_NAMES.sendConfirmation,
				{
					status: 'completed',
					payload: { userId },
					attempts: 1
				}
			)
			if (!recoveryPending) {
				await sagaRepository.updateInstanceStatus(saga.id, 'completed')
			}
		} catch (error) {
			await this.markPasswordResetStepFailed(
				saga.id,
				PASSWORD_RESET_STEP_NAMES.sendConfirmation,
				error
			)
		}

		return {
			data: {
				message:
					'Password has been reset successfully. Please log in with your new password.'
			},
			metadata: {
				resetAt: new Date().toISOString(),
				sessionsInvalidated: true
			}
		}
	}

	private async markPasswordResetStepFailed(
		sagaId: string,
		stepName: 'consumeRecoveryTokens' | 'revokeSessions' | 'sendConfirmation',
		error: unknown
	): Promise<void> {
		const sagaRepository = this.container.repositoryManager.get('saga')
		const message =
			error instanceof Error
				? error.message
				: 'Password-reset recovery step failed'

		try {
			await sagaRepository.updateStepStatus(sagaId, stepName, {
				status: 'failed',
				lastError: message,
				attempts: 1
			})
			await sagaRepository.updateInstanceStatus(sagaId, 'in-progress')
		} catch (sagaError) {
			this.container.logger.error(
				{ error: sagaError, sagaId, stepName },
				'Failed to persist password-reset recovery step failure'
			)
		}

		try {
			await this.container.services.jobService.dispatchJobScript(
				'maintenance',
				'SagaReconcileJob',
				new Job({
					id: sagaId,
					attempts: 0,
					logger: this.container.logger
				}),
				{
					delayMs: 60_000,
					attempts: 5,
					backoff: { type: 'exponential', delayMs: 60_000 }
				}
			)
		} catch (dispatchError) {
			this.container.logger.error(
				{ error: dispatchError, sagaId, stepName },
				'Failed to dispatch password-reset saga reconciler'
			)
		}
	}
}
