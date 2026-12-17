import { BadRequestError } from '@/errors'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { User } from '../../entities/User'
import { UserCreateJobInterface } from './UserCreateJobInterface'

/**
 * @class UserCreateUseCase
 * @description Handles the creation of a new user in the system without organizational context.
 * It ensures the email is unique, hashes the password, and saves the user through the UserRepository.
 * This use case creates a standalone user that can later be added to organizations or create their own.
 * Use this for admin user creation or when the user will be assigned to an organization later.
 * @permission user.create
 */
export class UserCreateUseCase extends UseCase<UserCreateJobInterface> {
	static readonly permission: string = 'user.create'

	constructor(container: DependencyContainer) {
		super(container)
	}

	/**
	 * Provides the validation schema and data for the `user.create` permission check.
	 * It dynamically generates the schema based on the permission config.
	 * @param {JobInterface} job - The job object containing the user context and request metadata.
	 * @param {DependencyContainer} container - The application's dependency container.
	 * @returns {Promise<UseCasePermissionValidationData>} A promise that resolves to the schema and data for validation.
	 */
	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	/**
	 * Executes the business logic for creating a new user without organizational context.
	 * @param {UserCreateJobInterface} job - The Job object containing the new user's data.
	 * @returns {Promise<UseCaseResponseInterface<User>>} A promise that resolves to the created user entity.
	 * @throws {BadRequestError} If the email is already in use.
	 */
	public async run(
		job: UserCreateJobInterface
	): Promise<UseCaseResponseInterface<User>> {
		const { email, password, name, ...rest } = job.getData()

		// Check if email is already in use globally
		const existingUser = await this.container.repositoryManager
			.get('user')
			.findByEmail(email)
		if (existingUser) {
			throw new BadRequestError('Email already in use')
		}

		const passwordHash = await this.container.libs.argon2.hash(password)

		// Users are provisioned directly as active: there is no public signup
		// or email verification flow in the base template.
		const newUserData = {
			name,
			...rest,
			email,
			passwordHash,
			status: 'active',
			config: rest.config ?? {} // Default to empty object if not provided
		}

		const createdUser = await this.container.repositoryManager
			.get('user')
			.create(newUserData)

		return {
			data: createdUser,
			metadata: {
				attempts: job.getAttempts(),
				message: 'User created successfully.'
			}
		}
	}
}
