import { ModuleManifest } from '@/core/registry/contracts'
import { AppError, HttpStatusCode } from '@/errors'
import {
	DatabaseClientsMap,
	databaseManager,
	Provider,
	PROVIDERS
} from '@/infrastructure/databaseManager'
import { applicationManifest } from '@/modules/applicationManifest'
import { AuditRepositoryInterface } from '@/modules/audit/entities/AuditRepositoryInterface'
import { PasswordRecoveryTokenRepositoryInterface } from '@/modules/auth/entities/PasswordRecoveryTokenRepositoryInterface'
import { MembershipRepositoryInterface } from '@/modules/membership/entities/MembershipRepositoryInterface'
import { ModuleRepositoryInterface } from '@/modules/module/entities/ModuleRepositoryInterface'
import { OrganizationRepositoryInterface } from '@/modules/organization/entities/OrganizationRepositoryInterface'
import { PermissionRepositoryInterface } from '@/modules/permission/entities/PermissionRepositoryInterface'
import { RoleRepositoryInterface } from '@/modules/role/entities/RoleRepositoryInterface'
import { SagaRepositoryInterface } from '@/modules/saga/entities/SagaRepositoryInterface'
import { SessionRepositoryInterface } from '@/modules/session/entities/SessionRepositoryInterface'
import { TaskRepositoryInterface } from '@/modules/task/entities/TaskRepositoryInterface'
import { UserRepositoryInterface } from '@/modules/user/entities/UserRepositoryInterface'
import { config, type Config } from '@/services/config'
import { DependencyContainer } from '@/types/core/dependencyContainer'

/** Maps each stable repository key to its domain repository interface. */
export interface RepositoryMap {
	audit: AuditRepositoryInterface
	membership: MembershipRepositoryInterface
	module: ModuleRepositoryInterface
	organization: OrganizationRepositoryInterface
	passwordRecoveryToken: PasswordRecoveryTokenRepositoryInterface
	permission: PermissionRepositoryInterface
	role: RoleRepositoryInterface
	saga: SagaRepositoryInterface
	session: SessionRepositoryInterface
	task: TaskRepositoryInterface
	user: UserRepositoryInterface
}

type RuntimeRepositoryBinding = {
	key: keyof RepositoryMap
	provider: Provider
	create: (client: unknown, container: DependencyContainer) => unknown
	select?: (config: Config) => boolean
}

export interface RepositoryManager {
	get<K extends keyof RepositoryMap>(name: K): RepositoryMap[K]
	getAll(): RepositoryMap
}

function isRuntimeRepositoryBinding(
	candidate: unknown
): candidate is RuntimeRepositoryBinding {
	if (
		typeof candidate !== 'object' ||
		candidate === null ||
		!('key' in candidate) ||
		!('provider' in candidate) ||
		!('create' in candidate)
	) {
		return false
	}
	return (
		typeof candidate.key === 'string' &&
		typeof candidate.provider === 'string' &&
		(PROVIDERS as readonly string[]).includes(candidate.provider) &&
		typeof candidate.create === 'function' &&
		(!('select' in candidate) || typeof candidate.select === 'function')
	)
}

/**
 * @function createRepositoryManager
 * @description Factory function that creates and initializes a repository manager.
 *
 * @param {DatabaseClientsMap} clients - A map of active database clients
 * @param {DependencyContainer} container - Dependency container with logger and other services
 * @param {readonly ModuleManifest[]} [modules] - Module manifests to collect repository bindings from
 * @returns {RepositoryManager} A new instance of the repository manager
 */
export function createRepositoryManager(
	clients: DatabaseClientsMap,
	container: DependencyContainer,
	modules: readonly ModuleManifest[] = applicationManifest.modules
): RepositoryManager {
	const repos: Partial<
		Record<keyof RepositoryMap, RepositoryMap[keyof RepositoryMap]>
	> = {}

	const bindings: RuntimeRepositoryBinding[] = []

	for (const module of modules) {
		for (const candidate of module.repositories) {
			if (!isRuntimeRepositoryBinding(candidate)) continue
			bindings.push(candidate)
		}
	}

	const bindingsByKey = new Map<
		keyof RepositoryMap,
		RuntimeRepositoryBinding[]
	>()
	for (const binding of bindings) {
		const keyBindings = bindingsByKey.get(binding.key) ?? []
		keyBindings.push(binding)
		bindingsByKey.set(binding.key, keyBindings)
	}

	for (const [key, keyBindings] of bindingsByKey) {
		const eligibleBindings = keyBindings.filter(
			binding => binding.select?.(config) ?? true
		)

		if (eligibleBindings.length === 0) {
			const declaredProviders = [
				...new Set(keyBindings.map(binding => binding.provider))
			].join(', ')
			throw new AppError(
				`Repository "${String(key)}" has no binding eligible for the current config (declared providers: ${declaredProviders})`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		if (eligibleBindings.length > 1) {
			const providers = eligibleBindings
				.map(binding => binding.provider)
				.join(', ')
			throw new AppError(
				`Repository "${String(key)}" has ambiguous binding selection: multiple bindings are eligible (${providers})`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		const selectedBinding = eligibleBindings[0]
		const client = clients[selectedBinding.provider]
		if (!client) continue

		repos[key] = selectedBinding.create(
			client,
			container
		) as RepositoryMap[typeof key]
	}

	return {
		get<K extends keyof RepositoryMap>(name: K): RepositoryMap[K] {
			const repo = repos[name]
			const binding =
				bindings.find(
					candidate =>
						candidate.key === name && (candidate.select?.(config) ?? true)
				) ?? bindings.find(candidate => candidate.key === name)
			if (!binding) {
				throw new AppError(
					`Repository "${String(name)}" is not bound in any module manifest`,
					HttpStatusCode.INTERNAL_SERVER_ERROR
				)
			}
			if (!repo) {
				throw new AppError(
					`Repository "${String(name)}" is not available for provider "${binding.provider}"`,
					HttpStatusCode.INTERNAL_SERVER_ERROR
				)
			}
			return repo as RepositoryMap[K]
		},
		getAll(): RepositoryMap {
			return repos as RepositoryMap
		}
	}
}

let repositoryManagerInstance: RepositoryManager | null = null
let dependencyContainerInstance: DependencyContainer | null = null

/**
 * @function setDependencyContainerForRepositoryManager
 * @description Sets the dependency container to be used by the repository manager.
 * This is called during dependency container initialization to ensure repositories
 * can access all required dependencies.
 *
 * @param {DependencyContainer} container - The fully initialized dependency container
 */
export function setDependencyContainerForRepositoryManager(
	container: DependencyContainer
): void {
	dependencyContainerInstance = container
}

/**
 * @function getRepositoryManager
 * @description Retrieves the singleton instance of the repository manager.
 * If it doesn't exist, it creates one using the initialized providers and dependency container.
 *
 * @returns {RepositoryManager} The singleton repository manager instance.
 * @throws {AppError} If dependency container has not been set
 */
export function getRepositoryManager(): RepositoryManager {
	if (repositoryManagerInstance) return repositoryManagerInstance

	if (!dependencyContainerInstance) {
		throw new AppError(
			'Repository manager cannot be created: dependency container not initialized. ' +
				'Call setDependencyContainerForRepositoryManager before accessing repositories.',
			HttpStatusCode.INTERNAL_SERVER_ERROR
		)
	}

	repositoryManagerInstance = createRepositoryManager(
		databaseManager.getAll(),
		dependencyContainerInstance
	)

	return repositoryManagerInstance
}

/**
 * Test helper: reset the repository manager instance and dependency container.
 */
export const resetRepositoryManager = (): void => {
	repositoryManagerInstance = null
	dependencyContainerInstance = null
}
