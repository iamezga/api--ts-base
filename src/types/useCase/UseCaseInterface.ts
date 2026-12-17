import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from './UseCasePermissionValidationData'
import { UseCaseResponseInterface } from './UseCaseResponseInterface'

export interface UseCaseInterface<
	J extends JobInterface = JobInterface,
	R extends UseCaseResponseInterface<unknown, unknown> =
		UseCaseResponseInterface
> {
	readonly permission?: string
	/**
	 * The static permission method. This method translates the raw permission configuration
	 * into a validation schema and the data needed for validation.
	 * @param job The Job object containing all request data.
	 * @param container The dependency container for resolving services.
	 * @returns The permission validation data.
	 */
	getPermissionValidationData?(
		job: JobInterface,
		container: DependencyContainer
	): Promise<UseCasePermissionValidationData>
	/**
	 * Executes the use case's business logic and returns its response.
	 * @param job The Job object containing all request data.
	 * @returns The response of the use case.
	 */
	run: (job: J) => Promise<R>
}
