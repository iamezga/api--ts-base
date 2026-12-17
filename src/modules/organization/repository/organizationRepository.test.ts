import { vi } from 'vitest'
import { DependencyContainer } from '../../../types/core/dependencyContainer'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '../../../test-utils/mocks'
import {
	Organization,
	OrganizationCreateInput,
	OrganizationUpdateInput
} from '../entities/Organization'
import { OrganizationRepository } from '../repository/OrganizationRepository'
import {
	TENANT_ROLE_TEMPLATES,
	TENANT_OWNER_ROLE_NAME
} from '@/modules/role/entities/tenantRoleTemplates'

describe('OrganizationRepository', () => {
	let repository: OrganizationRepository
	let dbMock: {
		$transaction: ReturnType<typeof vi.fn>
		organization: {
			findUnique: ReturnType<typeof vi.fn>
			findFirst: ReturnType<typeof vi.fn>
			findMany: ReturnType<typeof vi.fn>
			count: ReturnType<typeof vi.fn>
			create: ReturnType<typeof vi.fn>
			update: ReturnType<typeof vi.fn>
		}
	}
	let loggerMock: ReturnType<typeof createLoggerMock>
	let containerMock: DependencyContainer

	const prismaOrg = {
		id: 'org-1',
		name: 'Org1',
		slug: 'org1',
		email: null,
		phone: null,
		address: null,
		timezone: 'UTC',
		config: {},
		createdAt: new Date(),
		updatedAt: new Date(),
		deletedAt: null
	}

	const domainOrg: Organization = {
		id: 'org-1',
		name: 'Org1',
		slug: 'org1',
		email: null,
		phone: null,
		address: null,
		timezone: 'UTC',
		config: {},
		createdAt: prismaOrg.createdAt,
		updatedAt: prismaOrg.updatedAt,
		deletedAt: null
	}

	beforeEach(() => {
		dbMock = {
			$transaction: vi.fn(),
			organization: {
				findUnique: vi.fn(),
				findFirst: vi.fn(),
				findMany: vi.fn(),
				count: vi.fn(),
				create: vi.fn(),
				update: vi.fn()
			}
		}

		loggerMock = createLoggerMock()

		containerMock = createContainerMock({
			logger: loggerMock,
			repositoryManager: createRepositoryManagerMock()
		})

		repository = new OrganizationRepository(
			dbMock as unknown as ConstructorParameters<
				typeof OrganizationRepository
			>[0],
			containerMock
		)
	})

	it('should initialize repository and log info', () => {
		expect(loggerMock.debug).toHaveBeenCalledWith(
			'Repository initialized: organization'
		)
	})

	it('should create a new organization', async () => {
		const input: OrganizationCreateInput = {
			name: 'Org1',
			slug: 'org1',
			email: 'a@b.com',
			phone: '123',
			address: 'Street 1'
		}
		dbMock.organization.create.mockResolvedValue({
			...prismaOrg,
			email: 'a@b.com',
			phone: '123',
			address: 'Street 1'
		})

		const result = await repository.create(input)
		expect(dbMock.organization.create).toHaveBeenCalledWith({
			data: input
		})
		expect(result.name).toBe('Org1')
		expect(result.slug).toBe('org1')
	})

	it('should bootstrap tenant roles and the owner membership in one transaction', async () => {
		const roleIds = ['role-admin', 'role-editor', 'role-viewer']
		const transaction = {
			organization: {
				create: vi.fn().mockResolvedValue(prismaOrg)
			},
			permission: {
				findMany: vi.fn().mockResolvedValue(
					TENANT_ROLE_TEMPLATES.flatMap(template =>
						template.permissionKeys.map((key, index) => ({
							id: `p-${key}-${index}`,
							key
						}))
					)
				)
			},
			role: {
				create: vi
					.fn()
					.mockResolvedValueOnce({ id: roleIds[0] })
					.mockResolvedValueOnce({ id: roleIds[1] })
					.mockResolvedValueOnce({ id: roleIds[2] })
			},
			rolePermission: { createMany: vi.fn() },
			membership: {
				create: vi.fn().mockResolvedValue({ id: 'membership-1' })
			}
		}
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: typeof transaction) => Promise<unknown>) =>
				operation(transaction)
		)

		const result = await repository.createWithOwnerBootstrap(
			{ name: 'Org1', slug: 'org1' },
			'user-1'
		)

		expect(result.membershipId).toBe('membership-1')
		expect(result.organization.id).toBe('org-1')
		expect(transaction.role.create).toHaveBeenCalledTimes(
			TENANT_ROLE_TEMPLATES.length
		)
		expect(transaction.role.create).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				data: expect.objectContaining({
					organizationId: 'org-1',
					name: TENANT_OWNER_ROLE_NAME,
					active: true
				})
			})
		)
		expect(transaction.rolePermission.createMany).toHaveBeenCalledTimes(
			TENANT_ROLE_TEMPLATES.length
		)
		expect(transaction.membership.create).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					userId: 'user-1',
					organizationId: 'org-1',
					roleId: 'role-admin',
					status: 'active',
					isOwner: true
				})
			})
		)
	})

	it('should update an existing organization', async () => {
		const updateData: OrganizationUpdateInput = { address: 'Updated Street' }
		dbMock.organization.update.mockResolvedValue({
			...prismaOrg,
			address: 'Updated Street'
		})

		const result = await repository.update('1', updateData)
		expect(dbMock.organization.update).toHaveBeenCalledWith({
			where: { id: '1' },
			data: updateData
		})
		expect(result.address).toBe('Updated Street')
	})

	it('should delete an organization and return true', async () => {
		dbMock.organization.update.mockResolvedValue({ id: '1' })
		const result = await repository.delete('1')
		expect(dbMock.organization.update).toHaveBeenCalledWith({
			where: { id: '1' },
			data: { deletedAt: expect.any(Date) },
			select: { id: true }
		})
		expect(result).toBe(true)
	})

	it('should return false if delete fails', async () => {
		dbMock.organization.update.mockResolvedValue(null)
		const result = await repository.delete('missing')
		expect(result).toBe(false)
	})

	it('should find organization by id', async () => {
		dbMock.organization.findUnique.mockResolvedValue(prismaOrg)

		const result = await repository.findById('1')
		expect(dbMock.organization.findUnique).toHaveBeenCalledWith({
			where: { id: '1', deletedAt: null }
		})
		expect(result).toEqual(domainOrg)
	})

	it('should return null if findById does not find anything', async () => {
		dbMock.organization.findUnique.mockResolvedValue(null)
		const result = await repository.findById('missing')
		expect(result).toBeNull()
	})

	it('should find organization by name', async () => {
		dbMock.organization.findFirst.mockResolvedValue(prismaOrg)

		const result = await repository.findByName('Org1')
		expect(dbMock.organization.findFirst).toHaveBeenCalledWith({
			where: { name: 'Org1', deletedAt: null }
		})
		expect(result).toEqual(domainOrg)
	})

	it('should return null if findByName does not find anything', async () => {
		dbMock.organization.findFirst.mockResolvedValue(null)
		const result = await repository.findByName('MissingOrg')
		expect(result).toBeNull()
	})

	it('should find all non-deleted organizations', async () => {
		const orgs = [
			prismaOrg,
			{ ...prismaOrg, id: 'org-2', name: 'Org2', slug: 'org2' }
		]
		dbMock.organization.findMany.mockResolvedValue(orgs)

		const result = await repository.findAll()
		expect(dbMock.organization.findMany).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
		expect(result).toHaveLength(2)
		expect(result[1].name).toBe('Org2')
	})

	it('should paginate organizations using the requested filters', async () => {
		dbMock.organization.count.mockResolvedValue(15)
		dbMock.organization.findMany.mockResolvedValue([])

		const result = await repository.findMany(
			{ organizationId: 'org-1', name: 'acme' },
			{ page: 2, limit: 10, skip: 10, sortBy: 'name', sortOrder: 'asc' }
		)

		const where = {
			deletedAt: null,
			id: 'org-1',
			name: { contains: 'acme', mode: 'insensitive' }
		}
		expect(dbMock.organization.count).toHaveBeenCalledWith({ where })
		expect(dbMock.organization.findMany).toHaveBeenCalledWith({
			where,
			skip: 10,
			take: 10,
			orderBy: { name: 'asc' }
		})
		expect(result.pagination).toMatchObject({
			currentPage: 2,
			totalItems: 15,
			totalPages: 2,
			itemsPerPage: 10
		})
	})

	it('should paginate organizations with default filters when none are given', async () => {
		dbMock.organization.count.mockResolvedValue(0)
		dbMock.organization.findMany.mockResolvedValue([])

		await repository.findMany(
			{},
			{ page: 1, limit: 10, skip: 0, sortBy: 'name', sortOrder: 'asc' }
		)

		expect(dbMock.organization.count).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
	})

	it('should find organization by slug', async () => {
		dbMock.organization.findUnique.mockResolvedValue(prismaOrg)

		const result = await repository.findBySlug('org1')
		expect(dbMock.organization.findUnique).toHaveBeenCalledWith({
			where: { slug: 'org1' }
		})
		expect(result).toEqual(domainOrg)
	})

	it('should return null if findBySlug does not find anything', async () => {
		dbMock.organization.findUnique.mockResolvedValue(null)
		const result = await repository.findBySlug('non-existent-slug')
		expect(dbMock.organization.findUnique).toHaveBeenCalledWith({
			where: { slug: 'non-existent-slug' }
		})
		expect(result).toBeNull()
	})

	it('should return organization even if deleted when using findBySlug', async () => {
		const deletedOrg = { ...prismaOrg, deletedAt: new Date() }
		dbMock.organization.findUnique.mockResolvedValue(deletedOrg)

		const result = await repository.findBySlug('org1')
		expect(result?.deletedAt).toEqual(deletedOrg.deletedAt)
	})
})
