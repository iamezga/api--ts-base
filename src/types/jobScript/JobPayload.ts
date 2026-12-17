import { JobScriptKeys } from '@/jobScripts'
import { StableUseCaseId } from '@/core/registry'
import { AuthenticatedUser } from '@/modules/user/entities/User'

/**
 * Defines the payload structure for a job that executes a UseCase.
 */
export interface UseCaseJobPayload {
	payloadVersion: 1
	jobType: 'useCase'
	useCaseId: StableUseCaseId
	jobData: {
		id: string
		payload: Record<string, unknown>
		meta: Record<string, unknown>
		user?: AuthenticatedUser
	}
}

/**
 * Defines the payload structure for a job that executes a self-contained JobScript.
 */
export interface JobScriptJobPayload {
	id: string
	jobType: 'jobScript'
	scriptName: JobScriptKeys
	jobData: Record<string, unknown>
}

/**
 * A union type representing all possible job payload structures that the worker can process.
 */
export type AnyJobPayload = UseCaseJobPayload | JobScriptJobPayload
