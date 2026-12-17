import { getContainer } from '@/core/dependencyContainer'
import { AppError, HttpStatusCode } from '@/errors'
import { applicationManifest } from '@/modules/applicationManifest'

/**
 * Validates at startup that every use case registered in the application
 * manifest can be instantiated with the dependency container.
 *
 * This catches wiring errors (missing handlers, broken constructors) early,
 * before the application starts serving traffic.
 *
 * @throws {AppError} If any registered use case fails to instantiate.
 */
export function validateUseCases(): void {
	const errors: string[] = []
	const container = getContainer()

	for (const module of applicationManifest.modules) {
		for (const descriptor of module.useCases) {
			try {
				new descriptor.handler(container)
			} catch (error) {
				errors.push(
					`Use case "${descriptor.id}" could not be instantiated: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}
	}

	if (errors.length > 0) {
		throw new AppError(
			`Use case validation failed:\n${errors.map(e => `  - ${e}`).join('\n')}`,
			HttpStatusCode.INTERNAL_SERVER_ERROR
		)
	}
}
