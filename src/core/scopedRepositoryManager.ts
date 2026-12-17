import { AppError, HttpStatusCode } from '@/errors'
import type { RepositoryManager, RepositoryMap } from '@/core/repositoryManager'

export function createScopedRepositoryManager(
	manager: RepositoryManager,
	allowedKeys: readonly (keyof RepositoryMap)[],
	scope: string
): RepositoryManager {
	const allowed = new Set<keyof RepositoryMap>(allowedKeys)

	return {
		get<K extends keyof RepositoryMap>(name: K): RepositoryMap[K] {
			if (!allowed.has(name)) {
				throw new AppError(
					`${scope} cannot access undeclared repository "${String(name)}"`,
					HttpStatusCode.INTERNAL_SERVER_ERROR
				)
			}
			return manager.get(name)
		},
		getAll(): RepositoryMap {
			const all = manager.getAll()
			return Object.fromEntries(
				Object.entries(all).filter(([key]) =>
					allowed.has(key as keyof RepositoryMap)
				)
			) as RepositoryMap
		}
	}
}
