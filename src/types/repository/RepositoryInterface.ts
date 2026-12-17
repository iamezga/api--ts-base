import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'

/**
 * Minimum filter shape shared by all tenant-scoped repositories.
 * Domain-specific filter interfaces are structurally compatible with this via TypeScript
 * structural subtyping — explicit extension is not required.
 */
export interface BaseFilters {
	organizationId?: string
}

/**
 * Base interface for all repositories.
 * Provides standard CRUD operations to be implemented by each repository.
 *
 * Repositories use constructor injection to receive dependencies.
 * They extract only the dependencies they need from the DependencyContainer.
 *
 * @template T           The entity type handled by the repository.
 * @template CreateInput Input for creating a new entity.
 * @template UpdateInput Input for updating an existing entity.
 * @template F           Domain-specific filter type (defaults to BaseFilters).
 */
export interface RepositoryInterface<
	T,
	CreateInput,
	UpdateInput,
	F extends BaseFilters = BaseFilters
> {
	findById(id: string, organizationId?: string): Promise<T | null>
	create(data: CreateInput): Promise<T>
	update(id: string, data: UpdateInput, organizationId?: string): Promise<T>
	delete(id: string, organizationId?: string): Promise<boolean>
	findAll(organizationId?: string): Promise<T[]>
	findMany(
		filters: F,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<T>>
}
