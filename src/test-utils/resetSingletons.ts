import { resetContainer } from '@/core/dependencyContainer'
import { resetRepositoryManager } from '@/core/repositoryManager'

/**
 * Resets the singleton dependency container and repository manager so each
 * test starts with a clean slate. Only import this in test files that already
 * load the application graph — it pulls in the real container module.
 */
export function resetTestSingletons(): void {
	resetContainer()
	resetRepositoryManager()
}
