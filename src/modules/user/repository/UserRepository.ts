import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { UserAuthDetails } from '@/modules/auth/entities/AuthDataTypes'
import { UserRepositoryInterface } from '@/modules/user/entities/UserRepositoryInterface'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { TransactionContext } from '@/types/services/TransactionRunner'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import {
	UserAuthDetailsMapper,
	UserMapper,
	UserStatusMapper
} from '@/utils/mappers'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import {
	User,
	UserCreateInput,
	UserStatus,
	UserUpdateInput
} from '../entities/User'
import { UserFilters } from '../entities/UserFilters'

const userAuthDetailsInclude = {
	memberships: {
		where: { deletedAt: null },
		include: {
			organization: {
				select: {
					id: true,
					name: true,
					timezone: true
				}
			},
			role: {
				select: { id: true, name: true, label: true }
			}
		}
	}
} as const

export type UserAuthDetailsPayload = Prisma.UserGetPayload<{
	include: typeof userAuthDetailsInclude
}>

/**
 * @class UserRepository
 * @description Handles all user-related database operations using Prisma.
 *
 */
export class UserRepository implements UserRepositoryInterface {
	private userMapper = new UserMapper()
	private userAuthDetailsMapper = new UserAuthDetailsMapper()
	private userStatusMapper = new UserStatusMapper()
	private readonly logger: Logger

	constructor(
		private readonly db: DatabaseClientsMap['postgres'],
		container: DependencyContainer
	) {
		this.logger = container.logger

		this.logger.debug('Repository initialized: user')
	}

	/**
	 * Finds a user by id.
	 * @param id - The ID of the user.
	 * @returns {Promise<User | null>}
	 */
	async findById(id: string): Promise<User | null> {
		const prismaUser = await this.db.user.findUnique({
			where: { id, deletedAt: null }
		})
		return this.userMapper.mapOrNull(prismaUser)
	}

	/**
	 * Creates a new user
	 * Memberships should be created separately (membership or organization creation flow).
	 * @param data - The data for the new user.
	 * @returns {Promise<User>} The created user entity.
	 */
	async create(
		data: UserCreateInput,
		transaction?: TransactionContext
	): Promise<User> {
		const createData: Prisma.UserCreateInput = {
			...data,
			config:
				data.config !== undefined
					? (data.config as Prisma.InputJsonValue)
					: undefined
		}

		const db = (transaction as Prisma.TransactionClient | undefined) ?? this.db
		const prismaUser = await db.user.create({ data: createData })
		return this.userMapper.mapToDomain(prismaUser)
	}

	/**
	 * Updates an existing user.
	 * @param id - The ID of the user to update.
	 * @param data - The partial data to update.
	 * @returns {Promise<User>} The updated user entity.
	 * @throws {Error} If the user is not found (Prisma throws PrismaClientKnownRequestError with code P2025).
	 */
	async update(
		id: string,
		data: UserUpdateInput,
		transaction?: TransactionContext | string
	): Promise<User> {
		const db =
			typeof transaction === 'object' && transaction !== null
				? (transaction as unknown as Prisma.TransactionClient)
				: this.db
		const prismaUser = await db.user.update({
			where: { id },
			data: data as Prisma.UserUpdateInput
		})
		return this.userMapper.mapToDomain(prismaUser)
	}

	/**
	 * Deletes a user by ID. (soft delete)
	 * @param id - The ID of the user to delete.
	 * @returns {Promise<boolean>} True if the user was marked as deleted.
	 */
	async delete(id: string): Promise<boolean> {
		const user = await this.db.user.update({
			where: { id },
			data: { deletedAt: new Date() },
			select: { id: true }
		})
		return !!user
	}

	/**
	 * Retrieves all active users (where `deletedAt` is null).
	 * @returns {Promise<User[]>} An array of user entities.
	 */
	async findAll(): Promise<User[]> {
		const prismaUsers = await this.db.user.findMany({
			where: { deletedAt: null }
		})
		return this.userMapper.mapArrayToDomain(prismaUsers)
	}

	async findMany(
		filters: UserFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<User>> {
		const where: Prisma.UserWhereInput = { deletedAt: null }
		if (filters.organizationId) {
			where.memberships = {
				some: { organizationId: filters.organizationId, deletedAt: null }
			}
		}
		if (filters.status) where.status = filters.status
		if (filters.email)
			where.email = { contains: filters.email, mode: 'insensitive' }

		const totalItems = await this.db.user.count({ where })
		const records = await this.db.user.findMany({
			where,
			skip: pagination.skip,
			take: pagination.limit,
			orderBy: { [pagination.sortBy]: pagination.sortOrder }
		})

		return {
			items: this.userMapper.mapArrayToDomain(records),
			pagination: buildPaginationMeta(
				totalItems,
				pagination.page,
				pagination.limit
			)
		}
	}

	/**
	 * Finds a user by their email address.
	 * @param email - The email address of the user.
	 * @returns {Promise<User | null>}
	 */
	async findByEmail(email: string): Promise<User | null> {
		const prismaUser = await this.db.user.findUnique({ where: { email } })
		return this.userMapper.mapOrNull(prismaUser)
	}

	/**
	 * Stamps the user's last successful authentication timestamp.
	 * @param id - The ID of the user.
	 * @param lastLoginAt - The authentication timestamp to record.
	 */
	async updateLastLogin(id: string, lastLoginAt: Date): Promise<void> {
		await this.db.user.update({
			where: { id },
			data: { lastLogin: lastLoginAt }
		})
	}

	/**
	 * Finds a user by email, retrieving essential authentication fields.
	 * This is a convenience method optimized for authentication workflows.
	 *
	 * NOTE: Returns raw permission data without filtering. Business logic
	 * (filtering active/deleted permissions) should be applied in the use case layer.
	 *
	 * @param email - The email address of the user.
	 * @returns {Promise<UserAuthDetails | null>} User with raw permissions, or null if not found.
	 */
	async findUserAuthDetailsByEmail(
		email: string
	): Promise<UserAuthDetails | null> {
		const prismaUser = await this.db.user.findUnique({
			where: { email },
			include: userAuthDetailsInclude
		})
		return this.userAuthDetailsMapper.mapOrNull(prismaUser)
	}

	/**
	 * Finds a user status by id, retrieving essential status fields.
	 * @param id - User id.
	 * @returns {Promise<UserAuthDetails | null>}
	 */
	async findStatusById(id: string): Promise<UserStatus | null> {
		const user = await this.db.user.findUnique({
			where: { id },
			select: {
				name: true,
				surname: true,
				email: true,
				status: true,
				lastLogin: true,
				config: true,
				createdAt: true,
				updatedAt: true,
				deletedAt: true
			}
		})
		return this.userStatusMapper.mapOrNull(user)
	}

	/**
	 * Permanently removes a user record from the database (hard delete).
	 * Reserved for compensating transactions — use `delete` for normal soft-delete flows.
	 * @param id - The user ID to remove.
	 * @returns {Promise<boolean>} True if the record was removed.
	 */
	async hardDelete(
		id: string,
		transaction?: TransactionContext
	): Promise<boolean> {
		const db = (transaction as Prisma.TransactionClient | undefined) ?? this.db
		const result = await db.user.deleteMany({ where: { id } })
		return result.count > 0
	}
}
