import { BadRequestError, NotFoundError } from '@/errors'
import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { PermissionMapper } from '@/utils/mappers'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import {
	Permission,
	PermissionCreateInput,
	PermissionUpdateInput
} from '../entities/Permission'
import { PermissionFilters } from '../entities/PermissionFilters'
import { PermissionRepositoryInterface } from '../entities/PermissionRepositoryInterface'

/**
 * @class PermissionRepository
 * @description Implements PermissionRepositoryInterface for PostgreSQL using PrismaClient.
 * Handles mapping between domain entities and Prisma models for permissions.
 */
export class PermissionRepository implements PermissionRepositoryInterface {
	private permissionMapper = new PermissionMapper()

	private readonly logger: Logger

	constructor(
		readonly db: DatabaseClientsMap['postgres'],
		container: DependencyContainer
	) {
		this.logger = container.logger

		this.logger.debug('Repository initialized: permission')
	}

	/**
	 * Finds a permission by id.
	 * @param {string} id - The ID of the permission.
	 * @returns {Promise<Permission | null>} The permission entity or null if not found.
	 */
	async findById(id: string): Promise<Permission | null> {
		const prismaPermission = await this.db.permission.findUnique({
			where: { id, deletedAt: null }
		})
		return this.permissionMapper.mapOrNull(prismaPermission)
	}

	/**
	 * Creates a new permission.
	 * @param {PermissionCreateInput} data - The data for the new permission.
	 * @returns {Promise<Permission>} The created permission entity.
	 */
	async create(data: PermissionCreateInput): Promise<Permission> {
		try {
			const prismaPermission = await this.db.permission.create({
				data: { ...data } as Prisma.PermissionCreateInput
			})
			return this.permissionMapper.mapToDomain(prismaPermission)
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002')
					throw new BadRequestError('Permission key already in use')
				if (error.code === 'P2003')
					throw new BadRequestError('Permission module does not exist')
			}
			throw error
		}
	}

	/**
	 * Updates an existing permission.
	 * @param {string} id - The ID of the permission to update.
	 * @param {PermissionUpdateInput} data - The partial data to update.
	 * @returns {Promise<Permission>} The updated permission entity.
	 * @throws {NotFoundError} If the permission is missing or deleted.
	 */
	async update(id: string, data: PermissionUpdateInput): Promise<Permission> {
		try {
			const prismaPermission = await this.db.permission.update({
				where: { id, deletedAt: null },
				data: data as Prisma.PermissionUpdateInput
			})
			return this.permissionMapper.mapToDomain(prismaPermission)
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2025')
					throw new NotFoundError(`Permission with ID '${id}' not found`)
				if (error.code === 'P2002')
					throw new BadRequestError('Permission key already in use')
				if (error.code === 'P2003')
					throw new BadRequestError('Permission module does not exist')
			}
			throw error
		}
	}

	/**
	 * Deletes a permission by ID (soft delete).
	 * @param {string} id - The ID of the permission to delete.
	 * @returns {Promise<boolean>} True if the permission was marked as deleted, false otherwise.
	 */
	async delete(id: string): Promise<boolean> {
		try {
			await this.db.permission.update({
				where: { id, deletedAt: null },
				data: { deletedAt: new Date() },
				select: { id: true }
			})
			return true
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === 'P2025'
			) {
				throw new NotFoundError(`Permission with ID '${id}' not found`)
			}
			throw error
		}
	}

	/**
	 * Find all active permissions.
	 * @returns {Promise<Permission[]>} An array of permission entities.
	 */
	async findAll(): // organizationId is ignored
	Promise<Permission[]> {
		const prismaPermissions = await this.db.permission.findMany({
			where: {
				active: true,
				deletedAt: null // Only fetch non-deleted permissions
			}
		})
		return this.permissionMapper.mapArrayToDomain(prismaPermissions)
	}

	async findMany(
		filters: PermissionFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Permission>> {
		const where: Prisma.PermissionWhereInput = { deletedAt: null }
		if (filters.active !== undefined) where.active = filters.active
		if (filters.key) where.key = { contains: filters.key, mode: 'insensitive' }
		if (filters.moduleId) where.moduleId = filters.moduleId

		const totalItems = await this.db.permission.count({ where })
		const records = await this.db.permission.findMany({
			where,
			skip: pagination.skip,
			take: pagination.limit,
			orderBy: { [pagination.sortBy]: pagination.sortOrder }
		})

		return {
			items: this.permissionMapper.mapArrayToDomain(records),
			pagination: buildPaginationMeta(
				totalItems,
				pagination.page,
				pagination.limit
			)
		}
	}

	/**
	 * Finds a permission by key.
	 * @param {string} key - The unique key of the permission.
	 * @returns {Promise<Permission | null>} The permission entity or null if not found.
	 */
	async findByKey(key: string): Promise<Permission | null> {
		const prismaPermission = await this.db.permission.findUnique({
			where: { key, deletedAt: null }
		})
		return this.permissionMapper.mapOrNull(prismaPermission)
	}

	/**
	 * Finds multiple permissions by keys.
	 * @param {string[]} keys - An array of permission keys.
	 * @returns {Promise<Permission[]>} An array of permission entities found.
	 */
	async findByKeys(keys: string[]): Promise<Permission[]> {
		const prismaPermissions = await this.db.permission.findMany({
			where: {
				key: {
					in: keys
				},
				active: true,
				deletedAt: null // Only retrieve non-deleted permissions
			}
		})
		return this.permissionMapper.mapArrayToDomain(prismaPermissions)
	}
}
