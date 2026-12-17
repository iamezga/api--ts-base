import { RepositoryManager } from '@/core/repositoryManager'
import { Logger } from 'pino'

/**
 * Contract shared by all repositories.
 *
 * Repositories receive the DependencyContainer in their constructor and store
 * the dependencies they need. This interface exposes the two dependencies every
 * repository is expected to hold: the logger and the repository manager.
 */
export interface BaseRepository {
	readonly logger: Logger
	readonly repositoryManager: RepositoryManager
}
