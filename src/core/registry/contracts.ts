import {
	DatabaseClientsMap,
	Provider,
	PROVIDERS
} from '@/infrastructure/databaseManager'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseRules } from '@/types/useCase/UseCaseRulesInterface'
import { StableRepositoryId, StableUseCaseId } from './stableIds'
import type { Config } from '@/services/config'

export type UseCaseConstructor = {
	new (
		container: DependencyContainer,
		options?: Record<string, unknown>
	): {
		readonly permission?: string
		run(job: never): Promise<unknown>
	}
	readonly permission?: string
	readonly getPermissionValidationData?: (
		job: JobInterface,
		container: DependencyContainer
	) => Promise<UseCasePermissionValidationData>
}

export interface UseCaseDescriptor<
	Id extends StableUseCaseId = StableUseCaseId
> {
	readonly id: Id
	readonly handler: UseCaseConstructor
	readonly rules: UseCaseRules
	readonly permission?: string
}

export type ModuleKind = 'domain' | 'infrastructure'

/**
 * Who a module's use cases serve:
 * - `tenant`: organization-scoped users. Declared permissions must not be `system.*`.
 * - `platform`: SYSTEM administrators. Every declared permission must be `system.*`.
 * - `internal`: no external audience (infrastructure/operational support).
 *   Declared permissions must not be `system.*`.
 */
export type ModuleAudience = 'tenant' | 'platform' | 'internal'

export type RepositoryFactory<P extends Provider, Interface> = (
	client: DatabaseClientsMap[P],
	container: DependencyContainer
) => Interface

export interface RepositoryBinding<
	Key extends StableRepositoryId = StableRepositoryId,
	P extends Provider = Provider,
	Interface = unknown
> {
	readonly key: Key
	readonly provider: P
	readonly create: RepositoryFactory<P, Interface>
	readonly select?: (config: Config) => boolean
}

export interface ModuleManifest<
	Key extends string = string,
	UseCases extends readonly UseCaseDescriptor[] = readonly UseCaseDescriptor[],
	Repositories extends readonly unknown[] = readonly unknown[]
> {
	readonly key: Key
	readonly kind: ModuleKind
	readonly audience: ModuleAudience
	readonly consumes: readonly StableRepositoryId[]
	readonly useCases: UseCases
	readonly repositories: Repositories
}

export interface PlatformManifest {
	readonly repositoryAccess: readonly StableRepositoryId[]
}

export interface ApplicationManifest<
	Modules extends readonly ModuleManifest[] = readonly ModuleManifest[]
> {
	readonly modules: Modules
	readonly platform: PlatformManifest
}

export class RegistryValidationError extends Error {
	constructor(message: string) {
		super(message)
		this.name = 'RegistryValidationError'
	}
}

export function isStableUseCaseId(value: unknown): value is StableUseCaseId {
	return typeof value === 'string' && /^[a-z0-9]+(?:\.[a-z0-9]+)+$/.test(value)
}

function isProvider(value: unknown): value is Provider {
	return (
		typeof value === 'string' &&
		(PROVIDERS as readonly string[]).includes(value)
	)
}

function validateUseCases(
	useCases: readonly UseCaseDescriptor[],
	moduleKey: string
): void {
	const ids = new Set<string>()

	for (const descriptor of useCases) {
		if (!isStableUseCaseId(descriptor.id)) {
			throw new RegistryValidationError(
				`Invalid use-case ID "${String(descriptor.id)}" in module "${moduleKey}"`
			)
		}
		if (ids.has(descriptor.id)) {
			throw new RegistryValidationError(
				`Duplicate use-case ID "${descriptor.id}" in module "${moduleKey}"`
			)
		}
		ids.add(descriptor.id)

		if (typeof descriptor.handler !== 'function') {
			throw new RegistryValidationError(
				`Use-case "${descriptor.id}" in module "${moduleKey}" is missing a handler`
			)
		}

		const declaredPermission =
			typeof descriptor.handler.permission === 'string'
				? descriptor.handler.permission
				: undefined

		if (descriptor.permission) {
			if (
				typeof descriptor.handler.getPermissionValidationData !== 'function'
			) {
				throw new RegistryValidationError(
					`Use-case "${descriptor.id}" declares permission="${descriptor.permission}" but is missing getPermissionValidationData()`
				)
			}
			if (declaredPermission !== descriptor.permission) {
				throw new RegistryValidationError(
					`Use-case "${descriptor.id}" manifest permission="${descriptor.permission}" does not match handler permission="${String(declaredPermission)}"`
				)
			}
		} else if (declaredPermission) {
			throw new RegistryValidationError(
				`Use-case "${descriptor.id}" is public in the manifest but handler declares permission="${declaredPermission}"`
			)
		}
	}
}

function validateRepositories(
	repositories: readonly unknown[],
	moduleKey: string
): void {
	const bindings = new Map<string, Set<string>>()

	for (const candidate of repositories) {
		if (
			typeof candidate !== 'object' ||
			candidate === null ||
			!('key' in candidate) ||
			!('provider' in candidate) ||
			!('create' in candidate)
		) {
			throw new RegistryValidationError(
				`Repository in module "${moduleKey}" is missing required binding fields`
			)
		}
		const binding = candidate
		const key = binding.key
		const provider = binding.provider
		const create = binding.create

		if (typeof key !== 'string' || key.trim().length === 0) {
			throw new RegistryValidationError(
				`Invalid repository ID "${String(key)}" in module "${moduleKey}"`
			)
		}
		const providers = bindings.get(key) ?? new Set<string>()
		if (providers.has(provider as string)) {
			throw new RegistryValidationError(
				`Duplicate repository binding "${key}" for provider "${String(provider)}" in module "${moduleKey}"`
			)
		}
		providers.add(provider as string)
		bindings.set(key, providers)

		if (!isProvider(provider)) {
			throw new RegistryValidationError(
				`Repository "${key}" in module "${moduleKey}" uses unknown provider "${String(provider)}"`
			)
		}
		if ('select' in binding && typeof binding.select !== 'function') {
			throw new RegistryValidationError(
				`Repository "${key}" in module "${moduleKey}" has a select predicate that is not a function`
			)
		}
		if (typeof create !== 'function') {
			throw new RegistryValidationError(
				`Repository "${key}" in module "${moduleKey}" is missing a factory`
			)
		}
	}
}

export function validateModuleManifest(module: {
	readonly key: string
	readonly kind: ModuleKind
	readonly audience: ModuleAudience
	readonly consumes: readonly StableRepositoryId[]
	readonly useCases: readonly UseCaseDescriptor[]
	readonly repositories: readonly unknown[]
}): void {
	if (
		typeof module.kind !== 'string' ||
		(module.kind !== 'domain' && module.kind !== 'infrastructure')
	) {
		throw new RegistryValidationError(
			`Invalid kind "${String(module.kind)}" in module "${module.key}"`
		)
	}
	if (
		typeof module.audience !== 'string' ||
		(module.audience !== 'tenant' &&
			module.audience !== 'platform' &&
			module.audience !== 'internal')
	) {
		throw new RegistryValidationError(
			`Invalid audience "${String(module.audience)}" in module "${module.key}"`
		)
	}

	for (const descriptor of module.useCases) {
		const permission = descriptor.permission
		if (typeof permission !== 'string') {
			continue
		}
		const isSystemPermission = permission.startsWith('system.')
		if (module.audience === 'platform' && !isSystemPermission) {
			throw new RegistryValidationError(
				`Platform module "${module.key}" use-case "${descriptor.id}" must declare a system.* permission`
			)
		}
		if (module.audience !== 'platform' && isSystemPermission) {
			throw new RegistryValidationError(
				`Module "${module.key}" with audience "${module.audience}" cannot declare system.* permission "${permission}"`
			)
		}
	}
	if (!Array.isArray(module.consumes)) {
		throw new RegistryValidationError(
			`Invalid consumes in module "${module.key}": expected an array`
		)
	}

	const ownKeys = new Set<string>()
	for (const candidate of module.repositories) {
		if (
			typeof candidate === 'object' &&
			candidate !== null &&
			'key' in candidate &&
			typeof candidate.key === 'string'
		) {
			ownKeys.add(candidate.key)
		}
	}

	const consumedKeys = new Set<string>()
	for (const key of module.consumes) {
		if (typeof key !== 'string' || key.trim().length === 0) {
			throw new RegistryValidationError(
				`Invalid consumed repository key "${String(key)}" in module "${module.key}"`
			)
		}
		if (consumedKeys.has(key)) {
			throw new RegistryValidationError(
				`Duplicate consumed repository key "${key}" in module "${module.key}"`
			)
		}
		if (ownKeys.has(key)) {
			throw new RegistryValidationError(
				`Module "${module.key}" cannot consume its own repository "${key}"`
			)
		}
		consumedKeys.add(key)
	}
	validateUseCases(module.useCases, module.key)
	validateRepositories(module.repositories, module.key)
}

export function defineUseCaseDescriptor<const Id extends StableUseCaseId>(
	descriptor: UseCaseDescriptor<Id>
): UseCaseDescriptor<Id> {
	return descriptor
}

export function defineRepositoryBinding<
	const Key extends StableRepositoryId,
	const P extends Provider,
	Interface
>(
	binding: RepositoryBinding<Key, P, Interface>
): RepositoryBinding<Key, P, Interface> {
	return binding
}

export function defineModule<
	const Key extends string,
	const UseCases extends readonly UseCaseDescriptor[],
	const Repositories extends readonly unknown[]
>(module: {
	readonly key: Key
	readonly kind: ModuleKind
	readonly audience: ModuleAudience
	readonly consumes: readonly StableRepositoryId[]
	readonly useCases: UseCases
	readonly repositories: Repositories
}): ModuleManifest<Key, UseCases, Repositories> {
	validateModuleManifest(module)
	return module
}

export function defineApplication<
	const Modules extends readonly ModuleManifest[]
>(application: {
	readonly modules: Modules
	readonly platform: PlatformManifest
}): ApplicationManifest<Modules> {
	const useCaseIds = new Set<string>()
	const repositoryModules = new Map<string, string>()
	const boundRepositoryKeys = new Set<string>()

	for (const module of application.modules) {
		validateModuleManifest(module)

		for (const descriptor of module.useCases) {
			if (useCaseIds.has(descriptor.id)) {
				throw new RegistryValidationError(
					`Duplicate use-case ID "${descriptor.id}" in application`
				)
			}
			useCaseIds.add(descriptor.id)
		}

		for (const binding of module.repositories) {
			if (
				typeof binding !== 'object' ||
				binding === null ||
				!('key' in binding) ||
				typeof binding.key !== 'string'
			) {
				continue
			}
			const owner = repositoryModules.get(binding.key)
			if (owner && owner !== module.key) {
				throw new RegistryValidationError(
					`Duplicate repository ID "${binding.key}" in application`
				)
			}
			repositoryModules.set(binding.key, module.key)
			boundRepositoryKeys.add(binding.key)
		}
	}

	if (!Array.isArray(application.platform?.repositoryAccess)) {
		throw new RegistryValidationError(
			'Platform repositoryAccess must be declared as an array'
		)
	}

	const platformKeys = new Set<string>()
	for (const key of application.platform.repositoryAccess) {
		if (typeof key !== 'string' || key.trim().length === 0) {
			throw new RegistryValidationError(
				`Invalid platform repository key "${String(key)}"`
			)
		}
		if (platformKeys.has(key)) {
			throw new RegistryValidationError(
				`Duplicate platform repository key "${key}"`
			)
		}
		if (!boundRepositoryKeys.has(key)) {
			throw new RegistryValidationError(
				`Unknown platform repository key "${key}"`
			)
		}
		platformKeys.add(key)
	}

	for (const module of application.modules) {
		for (const key of module.consumes) {
			if (!boundRepositoryKeys.has(key)) {
				throw new RegistryValidationError(
					`Unknown consumed repository key "${key}" in module "${module.key}"`
				)
			}
		}
	}

	return application
}
