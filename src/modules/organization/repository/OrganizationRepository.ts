import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import {
	TENANT_OWNER_ROLE_NAME,
	TENANT_ROLE_TEMPLATES
} from '@/modules/role/entities/tenantRoleTemplates'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { OrganizationMapper } from '@/utils/mappers'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import {
	Organization,
	OrganizationCreateInput,
	OrganizationUpdateInput
} from '../entities/Organization'
import { OrganizationFilters } from '../entities/OrganizationFilters'
import {
	OwnerBootstrapResult,
	OrganizationRepositoryInterface
} from '../entities/OrganizationRepositoryInterface'

/**
 * @class OrganizationRepository
 * @description Implements OrganizationRepositoryInterface for PostgreSQL using PrismaClient.
 * Handles mapping between domain entities and Prisma models for organizations.
 */
export class OrganizationRepository implements OrganizationRepositoryInterface {
	private organizationMapper = new OrganizationMapper()

	private readonly logger: Logger

	constructor(
		readonly db: DatabaseClientsMap['postgres'],
		container: DependencyContainer
	) {
		this.logger = container.logger

		this.logger.debug('Repository initialized: organization')
	}

	/**
	 * Finds organization by ID.
	 * @param {string} id - The ID of the organization.
	 * @returns {Promise<Organization | null>} The organization entity or null if not found.
	 */
	async findById(id: string): Promise<Organization | null> {
		const prismaOrganization = await this.db.organization.findUnique({
			where: {
				id,
				deletedAt: null
			}
		})
		return this.organizationMapper.mapOrNull(prismaOrganization)
	}

	/**
	 * Creates a new organization.
	 * @param {OrganizationCreateInput} data - The data for the new organization.
	 * @returns {Promise<Organization>} The created organization entity.
	 */
	async create(data: OrganizationCreateInput): Promise<Organization> {
		const prismaOrganization = await this.db.organization.create({
			data: {
				...data
			} as Prisma.OrganizationCreateInput
		})
		return this.organizationMapper.mapToDomain(prismaOrganization)
	}

	/**
	 * Atomically bootstraps a new organization: creates the organization,
	 * provisions the static tenant roles from `TENANT_ROLE_TEMPLATES` with
	 * their permission assignments, and creates the owner membership for the
	 * given user.
	 */
	async createWithOwnerBootstrap(
		data: OrganizationCreateInput,
		userId: string
	): Promise<OwnerBootstrapResult> {
		return this.db.$transaction(async transaction => {
			const organization = await transaction.organization.create({
				data: {
					...data
				} as Prisma.OrganizationCreateInput
			})

			const permissions = await transaction.permission.findMany({
				where: {
					key: {
						in: TENANT_ROLE_TEMPLATES.flatMap(
							template => template.permissionKeys
						)
					},
					active: true,
					deletedAt: null
				},
				select: { id: true, key: true }
			})
			const permissionIdByKey = new Map(
				permissions.map(permission => [permission.key, permission.id])
			)

			let ownerRoleId: string | null = null
			for (const template of TENANT_ROLE_TEMPLATES) {
				const role = await transaction.role.create({
					data: {
						organizationId: organization.id,
						name: template.name,
						label: template.label,
						description: template.description,
						active: true
					}
				})
				if (template.name === TENANT_OWNER_ROLE_NAME) {
					ownerRoleId = role.id
				}
				const rolePermissions = template.permissionKeys
					.map(key => permissionIdByKey.get(key))
					.filter((id): id is string => Boolean(id))
					.map(permissionId => ({
						roleId: role.id,
						permissionId,
						config: {}
					}))
				if (rolePermissions.length > 0) {
					await transaction.rolePermission.createMany({
						data: rolePermissions
					})
				}
			}
			if (!ownerRoleId) {
				throw new Error('Owner role template is not configured')
			}

			const membership = await transaction.membership.create({
				data: {
					userId,
					organizationId: organization.id,
					roleId: ownerRoleId,
					status: 'active',
					isOwner: true,
					joinedAt: new Date()
				}
			})

			return {
				organization: this.organizationMapper.mapToDomain(organization),
				membershipId: membership.id
			}
		})
	}

	/**
	 * Updates an existing organization.
	 * @param {string} id - The ID of the organization to update.
	 * @param {OrganizationUpdateInput} data - The partial data to update.
	 * @returns {Promise<Organization>} The updated organization entity.
	 * @throws {Error} If the organization is not found (Prisma throws PrismaClientKnownRequestError with code P2025).
	 */
	async update(
		id: string,
		data: OrganizationUpdateInput
	): Promise<Organization> {
		const prismaOrganization = await this.db.organization.update({
			where: { id },
			data: data as Prisma.OrganizationUpdateInput
		})
		return this.organizationMapper.mapToDomain(prismaOrganization)
	}

	/**
	 * Deletes an organization by ID (logical deletion by setting 'deletedAt').
	 * @param {string} id - The ID of the organization to delete.
	 * @returns {Promise<boolean>} True if the organization was marked as deleted, false otherwise.
	 */
	async delete(id: string): Promise<boolean> {
		const organization = await this.db.organization.update({
			where: { id },
			data: { deletedAt: new Date() },
			select: { id: true }
		})
		return !!organization
	}

	/**
	 * Find all non-deleted organizations.
	 * @returns {Promise<Organization[]>} An array of organization entities.
	 */
	async findAll(): Promise<Organization[]> {
		const prismaOrganizations = await this.db.organization.findMany({
			where: {
				deletedAt: null
			}
		})
		return this.organizationMapper.mapArrayToDomain(prismaOrganizations)
	}

	async findMany(
		filters: OrganizationFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Organization>> {
		const where: Prisma.OrganizationWhereInput = { deletedAt: null }
		if (filters.organizationId) where.id = filters.organizationId
		if (filters.name)
			where.name = { contains: filters.name, mode: 'insensitive' }

		const totalItems = await this.db.organization.count({ where })
		const records = await this.db.organization.findMany({
			where,
			skip: pagination.skip,
			take: pagination.limit,
			orderBy: { [pagination.sortBy]: pagination.sortOrder }
		})

		return {
			items: this.organizationMapper.mapArrayToDomain(records),
			pagination: buildPaginationMeta(
				totalItems,
				pagination.page,
				pagination.limit
			)
		}
	}

	/**
	 * Finds an organization by name.
	 * @param {string} name - The unique name of the organization.
	 * @returns {Promise<Organization | null>} The organization entity or null if not found.
	 */
	async findByName(name: string): Promise<Organization | null> {
		const prismaOrganization = await this.db.organization.findFirst({
			where: {
				name,
				deletedAt: null
			}
		})
		return this.organizationMapper.mapOrNull(prismaOrganization)
	}

	/**
	 * Finds an organization by its unique slug.
	 * Slugs are used for subdomain routing and URL identification.
	 * @param {string} slug - The unique slug of the organization (e.g., 'acme', 'innovatech').
	 * @returns {Promise<Organization | null>} The organization entity or null if not found.
	 */
	async findBySlug(slug: string): Promise<Organization | null> {
		const prismaOrganization = await this.db.organization.findUnique({
			where: {
				slug
			}
		})
		return this.organizationMapper.mapOrNull(prismaOrganization)
	}
}
