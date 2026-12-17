import { AppError, HttpStatusCode } from '@/errors'
import { UserLoginDetails } from '@/modules/auth/entities/AuthDataTypes'
import { AuthenticatedUser } from '@/modules/user/entities/User'
import { JobInterface } from '@/types/job/JobInterface'
import { JobMetaInterface } from '@/types/job/JobMetaInterface'
import { Logger } from 'pino'

interface JobOptions {
	id: string
	attempts: number
	meta?: JobMetaInterface
	user?: AuthenticatedUser
	logger: Logger
}

/**
 * The Job class serves as the central context object for a single request lifecycle.
 *
 * Responsibilities:
 * - Transporting request data (payload) and metadata.
 * - Storing authentication details (user).
 * - Use case state control (e.g., progress, status).
 *
 * By encapsulating the request data the use case will only deal with pure business logic
 *
 * The class also makes sure to deep clone data to prevent anyone from accidentally changing it,
 * keeping the data's integrity safe throughout the process.
 */
export class Job<
	TData extends Record<string, unknown> = Record<string, unknown>
> implements JobInterface<TData> {
	private progress = 0

	private id: string
	private attempts: number
	private data: Partial<TData> = {}
	private recaptchaResponse?: string
	private meta: JobMetaInterface
	private user?: AuthenticatedUser
	public logger: Logger

	constructor(options: JobOptions) {
		this.id = options.id
		this.attempts = options.attempts
		this.meta = structuredClone(options.meta ?? ({} as JobMetaInterface))
		this.user = options.user ? structuredClone(options.user) : undefined
		this.logger = options.logger
	}

	/**
	 * Returns the unique identifier of the job.
	 * @returns {string}
	 */
	getId(): string {
		return this.id
	}

	/**
	 * Overwrites the entire metadata object for the job.
	 * @param {JobMetaInterface} meta - The new metadata object.
	 */
	setMeta(meta: JobMetaInterface): void {
		this.meta = structuredClone(meta)
	}

	/**
	 * Merges new properties into the existing metadata object.
	 * @param {Partial<JobMetaInterface>} meta - The metadata properties to update.
	 */
	updateMeta(meta: Partial<JobMetaInterface>): void {
		this.meta = structuredClone({ ...this.meta, ...meta })
	}

	/**
	 * Returns a deep clone of the job's metadata.
	 * @returns {JobMetaInterface}
	 */
	getMeta(): JobMetaInterface {
		return structuredClone(this.meta)
	}

	/**
	 * Merges new data into the job's payload.
	 * @param {Record<string, unknown>} data - The data to add.
	 */
	setData(data: Partial<TData>): void {
		this.data = structuredClone({ ...this.data, ...data })
	}

	/**
	 * Returns a deep clone of the job's input data.
	 * @returns {Record<string, unknown>}
	 */
	getData(): TData {
		return structuredClone(this.data) as TData
	}

	/**
	 * Sets the authenticated user for the job.
	 * @param {AuthenticatedUser} user - The authenticated user object.
	 */
	setUser(user: AuthenticatedUser): void {
		this.user = structuredClone(user)
	}

	/**
	 * Returns the full authenticated user object.
	 * @throws {AppError} If user data is missing in the context.
	 * @returns {AuthenticatedUser}
	 */
	getUser(): AuthenticatedUser {
		if (!this.user)
			throw new AppError(
				'User data is missing in Job context',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		return structuredClone(this.user)
	}

	/**
	 * Returns a public-safe representation of the authenticated user.
	 * Includes identity fields and memberships but excludes passwordHash and internal metadata.
	 * Used primarily for audit logging and API response context.
	 * @returns {UserLoginDetails | undefined}
	 */
	getPublicUser(): UserLoginDetails | undefined {
		if (!this.user) return undefined
		// Map to UserLoginDetails DTO — excludes passwordHash and internal job state.
		return {
			id: this.user.id,
			email: this.user.email,
			name: this.user.name,
			surname: this.user.surname,
			memberships: this.user.memberships,
			status: this.user.status,
			config: this.user.config
		}
	}

	/**
	 * Returns the number of attempts for this job.
	 * @returns {number}
	 */
	getAttempts(): number {
		return this.attempts
	}

	/**
	 * Sets the number of attempts for this job.
	 * @param {number} attempts - The new attempt count.
	 */
	setAttempts(attempts: number): void {
		this.attempts = attempts
	}

	/**
	 * Returns the current progress of the job as a percentage.
	 * @returns {number}
	 */
	getProgress(): number {
		return this.progress
	}

	/**
	 * Marks the job as failed and records the error details in its metadata.
	 * @param {string} errorId - A unique identifier for the error.
	 * @param {Error} err - The error object.
	 */
	markFailed(errorId: string, err: Error): void {
		this.updateMeta({
			status: 'failed',
			errorId,
			errorName: err.name,
			errorMessage: err.message,
			failedAt: new Date().toISOString()
		})
	}

	/**
	 * Marks the job as completed, updates its metadata.
	 */
	markCompleted(): void {
		this.updateMeta({
			status: 'completed',
			completedAt: new Date().toISOString()
		})
		this.logger.debug(`[Job ${this.id}] Completed`)
	}

	/**
	 * Marks the job as in progress, optionally updates the progress percentage.
	 * @param {number} [progress] - The initial progress percentage.
	 */
	markInProgress(progress?: number): void {
		if (progress !== undefined) {
			this.updateProgress(progress)
		}
		this.updateMeta({
			status: 'in_progress',
			updatedAt: new Date().toISOString()
		})

		this.logger.debug(`[Job ${this.id}] Progress: ${this.progress}%`)
	}

	/**
	 * Updates the job's progress percentage.
	 * @param {number} progress - The new progress percentage.
	 */
	updateProgress(progress: number): void {
		this.progress = progress
	}

	/**
	 * Returns the reCAPTCHA response token, if available.
	 * @returns {string | undefined}
	 */
	getRecaptchaResponse(): string | undefined {
		return this.recaptchaResponse
	}

	/**
	 * Sets the reCAPTCHA response token for the job.
	 * @param {string} recaptchaResponse - The reCAPTCHA token.
	 */
	setRecaptchaResponse(recaptchaResponse: string): void {
		this.recaptchaResponse = recaptchaResponse
	}
}
