import { BadRequestError } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { AuthPasswordChangeJobInterface } from './AuthPasswordChangeJobInterface'

/**
 * @class AuthPasswordChangeUseCase
 * @description Handles authenticated password change for the current user.
 * Verifies the current password, stores the new hash, and revokes ALL of the
 * user's sessions — the caller must re-authenticate afterwards.
 * Self-service endpoint: scoped to `job.getUser()`, no RBAC permission
 * (same category as `auth.me`).
 */
export class AuthPasswordChangeUseCase extends UseCase<AuthPasswordChangeJobInterface> {
	constructor(container: DependencyContainer) {
		super(container)
	}

	/**
	 * Executes the password change flow: verify current password, reject reuse,
	 * store the new hash, then wipe every session for the user.
	 * @param {AuthPasswordChangeJobInterface} job - The Job object containing the passwords.
	 * @returns {Promise<UseCaseResponseInterface<{ message: string }>>} Success response.
	 * @throws {BadRequestError} If the account is inactive, the current password
	 * is wrong, the new password matches the current one, or inputs are invalid.
	 */
	async run(
		job: AuthPasswordChangeJobInterface
	): Promise<UseCaseResponseInterface<{ message: string }>> {
		const user = job.getUser()
		const { currentPassword, newPassword } = job.getData()

		const userRepository = this.container.repositoryManager.get('user')
		const authDetails = await userRepository.findUserAuthDetailsByEmail(
			user.email
		)

		if (!authDetails || authDetails.deletedAt) {
			throw new BadRequestError('User account is not active', [
				{
					field: 'currentPassword',
					message: 'The user account is not active.',
					type: 'inactiveUser'
				}
			])
		}

		const passwordMatches = await this.container.libs.argon2.verify(
			authDetails.passwordHash,
			currentPassword
		)

		if (!passwordMatches) {
			throw new BadRequestError('Incorrect current password', [
				{
					field: 'currentPassword',
					message: 'The current password is incorrect.',
					type: 'incorrectPassword'
				}
			])
		}

		const passwordIsReused = await this.container.libs.argon2.verify(
			authDetails.passwordHash,
			newPassword
		)

		if (passwordIsReused) {
			throw new BadRequestError(
				'New password must be different from your current password',
				[
					{
						field: 'newPassword',
						message:
							'New password must be different from your current password.',
						type: 'passwordReuse'
					}
				]
			)
		}

		const passwordHash = await this.container.libs.argon2.hash(newPassword)
		await userRepository.update(user.id, { passwordHash })

		const sessionRepository = this.container.repositoryManager.get('session')
		await sessionRepository.deleteAllUserSessions(user.id)

		return {
			data: {
				message: 'Password changed. Please log in again.'
			},
			metadata: {
				passwordChangedAt: new Date().toISOString(),
				sessionsRevoked: true
			}
		}
	}
}
