import { NotFoundError } from '@/errors'
import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { Permission } from '@/modules/permission/entities/Permission'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import { TransactionContext } from '@/types/services/TransactionRunner'
import {
	Membership,
	MembershipCreateInput,
	MembershipUpdateInput
} from '../entities/Membership'
import { MembershipFilters } from '../entities/MembershipFilters'
import { MembershipRepositoryInterface } from '../entities/MembershipRepositoryInterface'

const membershipInclude = {
	organization: {
		select: { id: true, name: true, timezone: true }
	},
	role: {
		select: { id: true, name: true, label: true }
	}
} as const

export class MembershipRepository implements MembershipRepositoryInterface {
	private readonly logger: Logger

	constructor(
		private readonly db: DatabaseClientsMap['postgres'],
		private readonly container: DependencyContainer
	) {
		this.db = db
		this.logger = container.logger

		this.logger.debug('Repository initialized: membership')
	}

	private mapToEntity(member: {
		id: string
		userId: string
		organization: { id: string; name: string; timezone: string }
		role: {
			id: string
			name: string
			label: string
		}
		status: string
		isOwner: boolean
		config: unknown
		invitedAt: Date | null
		joinedAt: Date | null
		createdAt: Date
		updatedAt: Date
		deletedAt: Date | null
	}): Membership {
		return {
			id: member.id,
			userId: member.userId,
			organization: {
				id: member.organization.id,
				name: member.organization.name,
				timezone: member.organization.timezone
			},
			role: {
				id: member.role.id,
				name: member.role.name,
				label: member.role.label
			},
			status: member.status,
			isOwner: member.isOwner,
			config: member.config as Record<string, unknown>,
			invitedAt: member.invitedAt,
			joinedAt: member.joinedAt,
			createdAt: member.createdAt,
			updatedAt: member.updatedAt,
			deletedAt: member.deletedAt
		}
	}

	async findAll(organizationId?: string): Promise<Membership[]> {
		const members = await this.db.membership.findMany({
			where: {
				...(organizationId ? { organizationId } : {}),
				deletedAt: null
			},
			include: membershipInclude
		})
		return members.map(m => this.mapToEntity(m))
	}

	async findMany(
		filters: MembershipFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Membership>> {
		const where: Prisma.MembershipWhereInput = { deletedAt: null }
		if (filters.organizationId) where.organizationId = filters.organizationId
		if (filters.userId) where.userId = filters.userId
		if (filters.roleId) where.roleId = filters.roleId
		if (filters.status) where.status = filters.status

		const totalItems = await this.db.membership.count({ where })
		const records = await this.db.membership.findMany({
			where,
			skip: pagination.skip,
			take: pagination.limit,
			orderBy: { [pagination.sortBy]: pagination.sortOrder },
			include: membershipInclude
		})

		return {
			items: records.map(m => this.mapToEntity(m)),
			pagination: buildPaginationMeta(
				totalItems,
				pagination.page,
				pagination.limit
			)
		}
	}

	async create(
		data: MembershipCreateInput,
		transaction?: TransactionContext
	): Promise<Membership> {
		const client = transaction
			? (transaction as unknown as Prisma.TransactionClient)
			: this.db
		const membership = await client.membership.create({
			data: {
				...data,
				user: {
					connect: {
						id: data.userId
					}
				},
				organization: {
					connect: {
						id: data.organizationId
					}
				},
				role: {
					connect: {
						id: data.roleId
					}
				},
				config:
					data.config !== undefined
						? (data.config as Prisma.InputJsonValue)
						: undefined
			} as Prisma.MembershipCreateInput
		})

		return membership as unknown as Membership
	}

	async update(
		id: string,
		data: MembershipUpdateInput,
		organizationIdOrTransaction?: string | TransactionContext
	): Promise<Membership> {
		const client =
			typeof organizationIdOrTransaction === 'object'
				? (organizationIdOrTransaction as unknown as Prisma.TransactionClient)
				: this.db
		const whereClause: Prisma.MembershipWhereUniqueInput = { id }
		if (typeof organizationIdOrTransaction === 'string') {
			whereClause.organizationId = organizationIdOrTransaction
		}

		const { roleId, ...rest } = data
		const updateData: Prisma.MembershipUpdateInput = {
			...rest,
			...(roleId ? { role: { connect: { id: roleId } } } : {}),
			config:
				rest.config !== undefined
					? (rest.config as Prisma.InputJsonValue)
					: undefined
		}

		const member = await client.membership.update({
			where: whereClause,
			data: updateData,
			include: membershipInclude
		})
		return this.mapToEntity(member)
	}

	async delete(id: string, organizationId?: string): Promise<boolean> {
		const whereClause: Prisma.MembershipWhereUniqueInput = { id }
		if (organizationId) {
			whereClause.organizationId = organizationId
		}

		await this.db.membership.update({
			where: whereClause,
			data: { deletedAt: new Date() },
			select: { id: true }
		})
		return true
	}

	/**
	 * Finds a membership by its ID.
	 */
	async findById(id: string): Promise<Membership | null> {
		const member = await this.db.membership.findFirst({
			where: {
				id,
				deletedAt: null,
				status: 'active', // Ensure the membership is active
				user: { deletedAt: null, status: 'active' } // Ensure the user is active
			},
			include: membershipInclude
		})
		if (!member) return null
		return this.mapToEntity(member)
	}

	/**
	 * Finds a membership by its ID regardless of its status.
	 * Unlike `findById`, this includes non-active memberships (pending,
	 * suspended, inactive, rejected) so callers can distinguish them.
	 */
	async findByIdAnyStatus(id: string): Promise<Membership | null> {
		const member = await this.db.membership.findFirst({
			where: {
				id,
				deletedAt: null,
				user: { deletedAt: null, status: 'active' }
			},
			include: membershipInclude
		})
		if (!member) return null
		return this.mapToEntity(member)
	}

	/**
	 * Lightweight check for whether a membership exists and is active.
	 * Used by auth middleware on every request, so it avoids eager loads.
	 */
	async isActiveById(id: string): Promise<boolean> {
		const member = await this.db.membership.findFirst({
			where: {
				id,
				deletedAt: null,
				status: 'active'
			},
			select: { id: true }
		})
		return member !== null
	}

	/**
	 * Finds all memberships for a user.
	 */
	async findAllByUser(userId: string): Promise<Membership[]> {
		const members = await this.db.membership.findMany({
			where: { userId, deletedAt: null },
			include: membershipInclude
		})
		return members.map(m => this.mapToEntity(m))
	}

	async findByUserAndOrganization(
		userId: string,
		organizationId: string
	): Promise<Membership | null> {
		const member = await this.db.membership.findFirst({
			where: { userId, organizationId },
			include: membershipInclude
		})
		return member ? this.mapToEntity(member) : null
	}

	async countOwnersByOrganization(organizationId: string): Promise<number> {
		return this.db.membership.count({
			where: {
				organizationId,
				isOwner: true,
				status: 'active',
				deletedAt: null,
				user: { deletedAt: null, status: 'active' }
			}
		})
	}

	async countActiveMembersByOrganization(
		organizationId: string
	): Promise<number> {
		return this.db.membership.count({
			where: {
				organizationId,
				status: 'active',
				deletedAt: null
			}
		})
	}

	async getPermissions(id: string): Promise<Record<string, Permission>> {
		const member = await this.db.membership.findFirst({
			where: {
				id,
				deletedAt: null,
				status: 'active' // Ensure the membership is active
			},
			include: {
				role: {
					include: {
						permissions: {
							where: { deletedAt: null },
							include: { permission: true }
						}
					}
				}
			}
		})
		if (!member) {
			throw new NotFoundError('Membership not found or inactive')
		}

		return member.role.permissions.reduce(
			(acc, curr) => {
				if (!curr.permission.active || curr.permission.deletedAt) return acc
				const permission = this.container.utils.deepMerge(curr.permission, {
					config: curr.config
				}) as unknown as Permission
				return { ...acc, [curr.permission.key]: permission }
			},

			<Record<string, Permission>>{}
		)
	}
}
