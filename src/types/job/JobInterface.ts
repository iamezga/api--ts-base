import { UserLoginDetails } from '@/modules/auth/entities/AuthDataTypes'
import { AuthenticatedUser } from '@/modules/user/entities/User'
import { Logger } from 'pino'
import { JobMetaInterface } from './JobMetaInterface'

export interface JobInterface<
	TData extends Record<string, unknown> = Record<string, unknown>
> {
	logger: Logger

	getId(): string
	getMeta(): JobMetaInterface
	getData(): TData
	getUser(): AuthenticatedUser
	getPublicUser(): UserLoginDetails | undefined
	getAttempts(): number
	getProgress(): number
	getRecaptchaResponse(): string | undefined
	setMeta(meta: JobMetaInterface): void
	updateMeta(meta: Partial<JobMetaInterface>): void
	setData(data: Partial<TData>): void
	setUser(user: AuthenticatedUser): void
	setAttempts(attempts: number): void
	setRecaptchaResponse(recaptchaResponse: string): void
	markFailed(errorId: string, err: Error): void
	markCompleted(): void
	markInProgress(progress?: number): void
	updateProgress(progress: number): void
}
