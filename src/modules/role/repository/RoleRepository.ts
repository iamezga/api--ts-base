import { RepositoryManager } from '@/core/repositoryManager'
import { BadRequestError, NotFoundError } from '@/errors'
import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { RoleMapper, RoleWithPermissionsMapper } from '@/utils/mappers'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import {
	Role,
	RoleCreateInput,
	RoleUpdateInput,
	RoleWithPermissions
} from '../entities/Role'
import { RoleFilters } from '../entities/RoleFilters'
import { RoleRepositoryInterface } from '../entities/RoleRepositoryInterface'

const roleWithPermissionsInclude = {
	permissions: {
		where: { deletedAt: null },
		include: {
			permission: true
		}
	}
} as const // `as const` ensures literal types for keys for better inference

export type RoleWithPermissionsPayload = Prisma.RoleGetPayload<{
	include: typeof roleWithPermissionsInclude
}>

/**
 * @class RoleRepository
 * @description Implements RoleRepositoryInterface for PostgreSQL using PrismaClient.
 * Handles mapping between domain entities and Prisma models for roles,
 * and manages role-permission relationships.
 */
export class RoleRepository implements RoleRepositoryInterface {
	private roleMapper = new RoleMapper()
	private roleWithPermissionsMapper = new RoleWithPermissionsMapper()

	private readonly container: DependencyContainer
	private readonly logger: Logger

	constructor(
		readonly db: DatabaseClientsMap['postgres'],
		container: DependencyContainer
	) {
		this.container = container
		this.logger = container.logger

		this.logger.debug('Repository initialized: role')
	}

	/**
	 * Resolves the repository manager lazily. Repositories are constructed
	 * during `getRepositoryManager()` bootstrap with a partial container that
	 * does not yet expose `repositoryManager`, so reading it eagerly in the
	 * constructor would leave it permanently undefined.
	 */
	private get repositoryManager(): RepositoryManager {
		return this.container.repositoryManager
	}

	/**
	 * Finds a role by its unique identifier.
	 * @param {string} id - The ID of the role.
	 * @param {string} [organizationId] - Optional. The ID of the organization to scope the search.
	 * @returns {Promise<Role | null>} The role entity or null if not found.
	 */
	async findById(id: string, organizationId?: string): Promise<Role | null> {
		const whereClause: Prisma.RoleWhereInput = {
			id,
			deletedAt: null
		}

		if (organizationId) {
			whereClause.organizationId = organizationId
		}

		const prismaRole = await this.db.role.findFirst({
			where: whereClause
		})
		return this.roleMapper.mapOrNull(prismaRole)
	}

	/**
	 * Creates a new role and optionally assigns permissions.
	 * @param {RoleCreateInput} data - The data for the new role, including optional permissionKeys.
	 * @returns {Promise<Role>} The created role entity.
	 */
	async create(data: RoleCreateInput): Promise<Role> {
		const { permissionKeys, organizationId, ...roleData } = data

		const createData: Prisma.RoleCreateInput = {
			...roleData,
			organization: organizationId
				? { connect: { id: organizationId } }
				: undefined
		} as Prisma.RoleCreateInput

		if (permissionKeys && permissionKeys.length > 0) {
			const permissions = await this.repositoryManager
				.get('permission')
				.findByKeys(permissionKeys)
			if (permissions.length !== permissionKeys.length) {
				throw new BadRequestError(
					'One or more permission keys are invalid or not found.'
				)
			}
			createData.permissions = {
				create: permissions.map(p => ({
					permissionId: p.id,
					config: {} // Default configuration for the RolePermission relationship
				}))
			}
		}

		const prismaRole = await this.db.role.create({
			data: createData
		})
		return this.roleMapper.mapToDomain(prismaRole)
	}

	/**
	 * Updates an existing role and manages its permissions.
	 * @param {string} id - The ID of the role to update.
	 * @param {RoleUpdateInput} data - The partial data to update, including optional permissionKeysToAdd/ToRemove.
	 * @param {string} [organizationId] - Optional. The ID of the organization to scope the update.
	 * @returns {Promise<Role>} The updated role entity.
	 * @throws {Error} If the role is not found (Prisma throws PrismaClientKnownRequestError with code P2025).
	 */
	async update(
		id: string,
		data: RoleUpdateInput,
		organizationId?: string
	): Promise<Role> {
		const whereClause: Prisma.RoleWhereUniqueInput = { id }
		if (organizationId) {
			whereClause.organizationId = organizationId
		}
		const {
			permissionKeysToAdd,
			permissionKeysToRemove,
			organizationId: dataOrganizationId,
			...roleData
		} = data

		const updateData: Prisma.RoleUpdateInput = {
			...roleData,
			organization: dataOrganizationId
				? { connect: { id: dataOrganizationId } }
				: undefined
		} as Prisma.RoleUpdateInput

		if (permissionKeysToAdd && permissionKeysToAdd.length > 0) {
			const permissions = await this.repositoryManager
				.get('permission')
				.findByKeys(permissionKeysToAdd)
			if (permissions.length !== permissionKeysToAdd.length) {
				throw new BadRequestError(
					'One or more permission keys to add are invalid or not found.'
				)
			}
			// Connect permissions to the role (Prisma automatically handles creation if the relationship doesn't exist)
			updateData.permissions = {
				upsert: permissions.map(p => ({
					where: { roleId_permissionId: { roleId: id, permissionId: p.id } },
					update: { deletedAt: null }, // If it existed, reactivate it
					create: { permissionId: p.id, config: {} }
				}))
			}
		}

		if (permissionKeysToRemove && permissionKeysToRemove.length > 0) {
			const permissions = await this.repositoryManager
				.get('permission')
				.findByKeys(permissionKeysToRemove)
			if (permissions.length !== permissionKeysToRemove.length) {
				throw new BadRequestError(
					'One or more permission keys to remove are invalid or not found.'
				)
			}
			await this.db.rolePermission.updateMany({
				where: {
					roleId: id,
					permissionId: { in: permissions.map(p => p.id) }
				},
				data: { deletedAt: new Date() }
			})
		}

		const prismaRole = await this.db.role.update({
			where: whereClause,
			data: updateData
		})
		return this.roleMapper.mapToDomain(prismaRole)
	}

	/**
	 * Deletes a role by its ID (logical deletion by setting 'deletedAt').
	 * Also logically deletes all associated role-permission relations.
	 * @param {string} id - The ID of the role to delete.
	 * @param {string} [organizationId] - Optional. The ID of the organization to scope the deletion.
	 * @returns {Promise<boolean>} True if the role was marked as deleted, false otherwise.
	 */
	async delete(id: string, organizationId?: string): Promise<boolean> {
		const whereClause: Prisma.RoleWhereUniqueInput = { id }
		if (organizationId) {
			whereClause.organizationId = organizationId
		}

		await this.db.$transaction(async prismaTransaction => {
			await prismaTransaction.role.update({
				where: whereClause,
				data: { deletedAt: new Date() }
			})

			await prismaTransaction.rolePermission.updateMany({
				where: { roleId: id },
				data: { deletedAt: new Date() }
			})
		})

		return true // If the transaction was successful
	}

	/**
	 * Retrieves all active and non-deleted roles.
	 * @param {string} [organizationId] - Optional. The ID of the organization to scope the search.
	 * @returns {Promise<Role[]>} An array of role entities.
	 */
	async findAll(organizationId?: string): Promise<Role[]> {
		const whereClause: Prisma.RoleWhereInput = {
			active: true,
			deletedAt: null
		}
		if (organizationId) {
			whereClause.organizationId = organizationId
		}
		const prismaRoles = await this.db.role.findMany({
			where: whereClause
		})
		return this.roleMapper.mapArrayToDomain(prismaRoles)
	}

	async findMany(
		filters: RoleFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Role>> {
		const where: Prisma.RoleWhereInput = { deletedAt: null }
		if (!filters.includeInactive) where.active = true
		if (filters.organizationId) where.organizationId = filters.organizationId
		if (filters.name)
			where.name = { contains: filters.name, mode: 'insensitive' }

		const totalItems = await this.db.role.count({ where })
		const records = await this.db.role.findMany({
			where,
			skip: pagination.skip,
			take: pagination.limit,
			orderBy: { [pagination.sortBy]: pagination.sortOrder }
		})

		return {
			items: this.roleMapper.mapArrayToDomain(records),
			pagination: buildPaginationMeta(
				totalItems,
				pagination.page,
				pagination.limit
			)
		}
	}

	/**
	 * Finds a role by its ID and includes its associated permissions.
	 * @param {string} id - The ID of the role.
	 * @param {string} [organizationId] - Optional. The ID of the organization to scope the search.
	 * @returns {Promise<RoleWithPermissions | null>} The role entity with permissions or null.
	 */
	async findByIdWithPermissions(
		id: string,
		organizationId?: string
	): Promise<RoleWithPermissions | null> {
		const whereClause: Prisma.RoleWhereInput = {
			id,
			deletedAt: null
		}
		if (organizationId) {
			whereClause.organizationId = organizationId
		}
		const prismaRole = await this.db.role.findFirst({
			where: whereClause,
			include: roleWithPermissionsInclude
		})
		return this.roleWithPermissionsMapper.mapOrNull(prismaRole)
	}

	/**
	 * Finds a role by its name within a specific organization (or globally if organizationId is null).
	 * @param {string} name - The unique name of the role.
	 * @param {string | null} organizationId - The ID of the organization or null for global roles.
	 * @returns {Promise<Role | null>} The role entity or null if not found.
	 */
	async findByName(name: string, organizationId: string): Promise<Role | null> {
		const prismaRole = await this.db.role.findFirst({
			where: {
				name,
				organizationId,
				deletedAt: null
			}
		})
		return this.roleMapper.mapOrNull(prismaRole)
	}

	/**
	 * Assigns multiple permissions to a role.
	 * @param {string} roleId - The ID of the role.
	 * @param {string[]} permissionIds - An array of permission IDs to assign.
	 * @returns {Promise<void>}
	 */
	async assignPermissionsToRole(
		roleId: string,
		permissionIds: string[],
		organizationId?: string
	): Promise<void> {
		const whereClause: Prisma.RoleWhereUniqueInput = { id: roleId }
		if (organizationId) {
			whereClause.organizationId = organizationId
		}

		await this.db.$transaction(async tx => {
			const role = await tx.role.findFirst({ where: whereClause })
			if (!role) {
				throw new NotFoundError(
					'Role not found or does not belong to the specified organization.'
				)
			}

			await tx.rolePermission.createMany({
				data: permissionIds.map(pid => ({
					roleId: roleId,
					permissionId: pid,
					config: {}
				})),
				skipDuplicates: true // Does not fail if the relationship already exists
			})

			await tx.rolePermission.updateMany({
				where: {
					roleId: roleId,
					permissionId: { in: permissionIds },
					deletedAt: { not: null }
				},
				data: { deletedAt: null }
			})
		})
	}

	/**
	 * Removes multiple permissions from a role (logical deletion of the relationship).
	 * @param {string} roleId - The ID of the role.
	 * @param {string[]} permissionIds - An array of permission IDs to remove.
	 * @returns {Promise<void>}
	 */
	async removePermissionsFromRole(
		roleId: string,
		permissionIds: string[],
		organizationId?: string
	): Promise<void> {
		const whereClause: Prisma.RoleWhereUniqueInput = { id: roleId }
		if (organizationId) {
			whereClause.organizationId = organizationId
		}

		await this.db.$transaction(async tx => {
			const role = await tx.role.findFirst({ where: whereClause })
			if (!role) {
				throw new NotFoundError(
					'Role not found or does not belong to the specified organization.'
				)
			}
			await tx.rolePermission.updateMany({
				where: {
					roleId: roleId,
					permissionId: { in: permissionIds },
					deletedAt: null // Only if not already logically deleted
				},
				data: { deletedAt: new Date() }
			})
		})
	}
}
