import { vi } from 'vitest'
import { NotFoundError } from '../../../errors'
import { DependencyContainer } from '../../../types/core/dependencyContainer'
import { NormalizedPaginationInput } from '../../../types/pagination'
import { createContainerMock } from '../../../test-utils/mocks'
import { utils } from '../../../utils'
import { MembershipRepository } from './MembershipRepository'

describe('MembershipRepository', () => {
	let repository: MembershipRepository
	let dbMock: {
		membership: {
			findFirst: ReturnType<typeof vi.fn>
			findMany: ReturnType<typeof vi.fn>
			count: ReturnType<typeof vi.fn>
			create: ReturnType<typeof vi.fn>
			update: ReturnType<typeof vi.fn>
		}
	}
	let containerMock: DependencyContainer

	const mockPrismaMember = {
		id: 'm1',
		userId: 'u1',
		organization: { id: 'o1', name: 'Org1', timezone: 'UTC' },
		role: { id: 'r1', name: 'admin', label: 'Admin' },
		status: 'active',
		isOwner: true,
		config: { foo: 'bar' },
		invitedAt: null,
		joinedAt: new Date(),
		createdAt: new Date(),
		updatedAt: new Date(),
		deletedAt: null
	}

	const expectedInclude = {
		organization: {
			select: { id: true, name: true, timezone: true }
		},
		role: {
			select: { id: true, name: true, label: true }
		}
	}

	beforeEach(() => {
		dbMock = {
			membership: {
				findFirst: vi.fn(),
				findMany: vi.fn(),
				count: vi.fn(),
				create: vi.fn(),
				update: vi.fn()
			}
		}
		containerMock = createContainerMock({ extra: { utils } })
		repository = new MembershipRepository(
			dbMock as unknown as ConstructorParameters<
				typeof MembershipRepository
			>[0],
			containerMock
		)
	})

	it('should find a membership by id', async () => {
		dbMock.membership.findFirst.mockResolvedValue(mockPrismaMember)
		const result = await repository.findById('m1')
		expect(dbMock.membership.findFirst).toHaveBeenCalledWith({
			where: {
				id: 'm1',
				status: 'active',
				deletedAt: null,
				user: { deletedAt: null, status: 'active' }
			},
			include: expectedInclude
		})
		expect(result).toMatchObject({
			id: 'm1',
			organization: {
				id: 'o1',
				name: 'Org1',
				timezone: 'UTC'
			},
			role: { id: 'r1', name: 'admin', label: 'Admin' },
			status: 'active',
			isOwner: true
		})
	})

	it('should return null if membership not found', async () => {
		dbMock.membership.findFirst.mockResolvedValue(null)
		const result = await repository.findById('m2')
		expect(result).toBeNull()
	})

	it('should find a membership by id regardless of status', async () => {
		dbMock.membership.findFirst.mockResolvedValue({
			...mockPrismaMember,
			status: 'suspended'
		})
		const result = await repository.findByIdAnyStatus('m1')
		expect(dbMock.membership.findFirst).toHaveBeenCalledWith({
			where: {
				id: 'm1',
				deletedAt: null,
				user: { deletedAt: null, status: 'active' }
			},
			include: expectedInclude
		})
		expect(result?.status).toBe('suspended')
	})

	it('should return null from findByIdAnyStatus when membership is missing', async () => {
		dbMock.membership.findFirst.mockResolvedValue(null)
		const result = await repository.findByIdAnyStatus('m2')
		expect(result).toBeNull()
	})

	it('should report whether a membership is active with a lightweight query', async () => {
		dbMock.membership.findFirst.mockResolvedValue({ id: 'm1' })
		await expect(repository.isActiveById('m1')).resolves.toBe(true)
		expect(dbMock.membership.findFirst).toHaveBeenCalledWith({
			where: { id: 'm1', deletedAt: null, status: 'active' },
			select: { id: true }
		})
	})

	it('should report false when the membership is not active', async () => {
		dbMock.membership.findFirst.mockResolvedValue(null)
		await expect(repository.isActiveById('m1')).resolves.toBe(false)
	})

	it('should find all memberships for a user', async () => {
		dbMock.membership.findMany.mockResolvedValue([
			mockPrismaMember,
			{
				id: 'm2',
				organization: { id: 'o2', name: 'Org2', timezone: 'UTC' },
				role: { id: 'r2', name: 'user', label: 'User' },
				status: 'pending',
				isOwner: false,
				config: {},
				invitedAt: null,
				joinedAt: null,
				createdAt: new Date(),
				updatedAt: new Date(),
				deletedAt: null
			}
		])
		const result = await repository.findAllByUser('u1')
		expect(dbMock.membership.findMany).toHaveBeenCalledWith({
			where: { userId: 'u1', deletedAt: null },
			include: expectedInclude
		})
		expect(result).toHaveLength(2)
		expect(result[0].organization.id).toBe('o1')
		expect(result[1].organization.id).toBe('o2')
	})

	it('should find all memberships scoped to an organization', async () => {
		dbMock.membership.findMany.mockResolvedValue([mockPrismaMember])
		const result = await repository.findAll('o1')
		expect(dbMock.membership.findMany).toHaveBeenCalledWith({
			where: { organizationId: 'o1', deletedAt: null },
			include: expectedInclude
		})
		expect(result).toHaveLength(1)
		expect(result[0].id).toBe('m1')
	})

	it('should find all memberships without org scope', async () => {
		dbMock.membership.findMany.mockResolvedValue([mockPrismaMember])
		await repository.findAll()
		expect(dbMock.membership.findMany).toHaveBeenCalledWith({
			where: { deletedAt: null },
			include: expectedInclude
		})
	})

	it('should update a membership', async () => {
		const updated = { ...mockPrismaMember, status: 'active', isOwner: false }
		dbMock.membership.update.mockResolvedValue(updated)
		const result = await repository.update('m1', {
			status: 'active',
			isOwner: false
		})
		expect(dbMock.membership.update).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'm1' },
				data: expect.objectContaining({ status: 'active', isOwner: false })
			})
		)
		expect(result.id).toBe('m1')
		expect(result.status).toBe('active')
	})

	it('should update a membership with a new role', async () => {
		dbMock.membership.update.mockResolvedValue(mockPrismaMember)
		await repository.update('m1', { roleId: 'r2' })
		expect(dbMock.membership.update).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({ role: { connect: { id: 'r2' } } })
			})
		)
	})

	it('should soft-delete a membership', async () => {
		dbMock.membership.update.mockResolvedValue({ id: 'm1' })
		const result = await repository.delete('m1')
		expect(dbMock.membership.update).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'm1' },
				data: expect.objectContaining({ deletedAt: expect.any(Date) })
			})
		)
		expect(result).toBe(true)
	})

	it('should soft-delete scoped to an organization', async () => {
		dbMock.membership.update.mockResolvedValue({ id: 'm1' })
		await repository.delete('m1', 'o1')
		expect(dbMock.membership.update).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'm1', organizationId: 'o1' }
			})
		)
	})

	it('should create a membership with config', async () => {
		dbMock.membership.create.mockResolvedValue(mockPrismaMember)
		const result = await repository.create({
			organizationId: 'o1',
			userId: 'u1',
			roleId: 'r1',
			status: 'active',
			isOwner: false,
			config: { foo: 'bar' },
			invitedAt: null,
			joinedAt: new Date()
		})
		expect(dbMock.membership.create).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					config: { foo: 'bar' },
					user: { connect: { id: 'u1' } },
					organization: { connect: { id: 'o1' } },
					role: { connect: { id: 'r1' } }
				})
			})
		)
		expect(result.id).toBe('m1')
	})

	it('should create a membership without config', async () => {
		dbMock.membership.create.mockResolvedValue(mockPrismaMember)
		await repository.create({
			organizationId: 'o1',
			userId: 'u1',
			roleId: 'r1',
			status: 'active',
			isOwner: false,
			invitedAt: null,
			joinedAt: null
		})
		expect(dbMock.membership.create).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({ config: undefined })
			})
		)
	})

	it('should update a membership scoped to an organization with config', async () => {
		dbMock.membership.update.mockResolvedValue(mockPrismaMember)
		await repository.update(
			'm1',
			{ status: 'suspended', config: { reason: 'test' } },
			'o1'
		)
		expect(dbMock.membership.update).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'm1', organizationId: 'o1' },
				data: expect.objectContaining({
					status: 'suspended',
					config: { reason: 'test' }
				})
			})
		)
	})

	it('should find many memberships with all filters', async () => {
		const pagination: NormalizedPaginationInput = {
			page: 2,
			limit: 10,
			sortBy: 'createdAt',
			sortOrder: 'desc',
			skip: 10
		}
		dbMock.membership.count.mockResolvedValue(25)
		dbMock.membership.findMany.mockResolvedValue([mockPrismaMember])

		const result = await repository.findMany(
			{
				organizationId: 'o1',
				userId: 'u1',
				roleId: 'r1',
				status: 'active'
			},
			pagination
		)

		const expectedWhere = {
			deletedAt: null,
			organizationId: 'o1',
			userId: 'u1',
			roleId: 'r1',
			status: 'active'
		}
		expect(dbMock.membership.count).toHaveBeenCalledWith({
			where: expectedWhere
		})
		expect(dbMock.membership.findMany).toHaveBeenCalledWith({
			where: expectedWhere,
			skip: 10,
			take: 10,
			orderBy: { createdAt: 'desc' },
			include: expectedInclude
		})
		expect(result.items).toHaveLength(1)
		expect(result.pagination).toMatchObject({
			currentPage: 2,
			totalPages: 3,
			totalItems: 25,
			itemsPerPage: 10,
			hasNextPage: true,
			hasPreviousPage: true
		})
	})

	it('should find many memberships without filters', async () => {
		const pagination: NormalizedPaginationInput = {
			page: 1,
			limit: 20,
			sortBy: 'createdAt',
			sortOrder: 'asc',
			skip: 0
		}
		dbMock.membership.count.mockResolvedValue(0)
		dbMock.membership.findMany.mockResolvedValue([])

		const result = await repository.findMany({}, pagination)

		expect(dbMock.membership.count).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
		expect(result.items).toHaveLength(0)
		expect(result.pagination.totalItems).toBe(0)
	})

	it('should throw NotFoundError when getting permissions of a missing membership', async () => {
		dbMock.membership.findFirst.mockResolvedValue(null)
		await expect(repository.getPermissions('missing')).rejects.toThrow(
			NotFoundError
		)
	})

	it('should find a membership by user and organization including soft-deleted', async () => {
		dbMock.membership.findFirst.mockResolvedValue({
			...mockPrismaMember,
			deletedAt: new Date()
		})

		const result = await repository.findByUserAndOrganization('u1', 'o1')

		expect(dbMock.membership.findFirst).toHaveBeenCalledWith({
			where: { userId: 'u1', organizationId: 'o1' },
			include: expectedInclude
		})
		expect(result?.id).toBe('m1')
	})

	it('should return null when no membership matches user and organization', async () => {
		dbMock.membership.findFirst.mockResolvedValue(null)

		await expect(
			repository.findByUserAndOrganization('u1', 'o1')
		).resolves.toBeNull()
	})

	it('should count only active owners in an organization', async () => {
		dbMock.membership.count.mockResolvedValue(1)

		const result = await repository.countOwnersByOrganization('o1')

		expect(dbMock.membership.count).toHaveBeenCalledWith({
			where: {
				organizationId: 'o1',
				isOwner: true,
				status: 'active',
				deletedAt: null,
				user: { deletedAt: null, status: 'active' }
			}
		})
		expect(result).toBe(1)
	})

	it('should count active members of an organization', async () => {
		dbMock.membership.count.mockResolvedValue(1)

		const result = await repository.countActiveMembersByOrganization('o1')

		expect(dbMock.membership.count).toHaveBeenCalledWith({
			where: {
				organizationId: 'o1',
				status: 'active',
				deletedAt: null
			}
		})
		expect(result).toBe(1)
	})

	it('should run writes on the provided transaction client', async () => {
		const txMembership = {
			create: vi.fn().mockResolvedValue(mockPrismaMember),
			update: vi.fn().mockResolvedValue(mockPrismaMember)
		}
		const transaction = {
			membership: txMembership
		} as never

		await repository.create(
			{
				organizationId: 'o1',
				userId: 'u1',
				roleId: 'r1',
				status: 'pending',
				isOwner: false,
				invitedAt: null,
				joinedAt: null
			},
			transaction
		)
		expect(txMembership.create).toHaveBeenCalled()

		await repository.update('m1', { status: 'active' }, transaction)
		expect(txMembership.update).toHaveBeenCalled()
	})

	it('should resolve permissions from the role', async () => {
		const buildPermission = (key: string, overrides = {}) => ({
			id: `p-${key}`,
			key,
			label: key,
			description: null,
			config: {},
			active: true,
			moduleId: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null,
			...overrides
		})

		dbMock.membership.findFirst.mockResolvedValue({
			...mockPrismaMember,
			role: {
				...mockPrismaMember.role,
				permissions: [
					{
						permission: buildPermission('membership.create'),
						config: { limit: 5 },
						deletedAt: null
					},
					{ permission: buildPermission('role.view'), config: {} },
					{
						permission: buildPermission('role.inactive', {
							active: false
						}),
						config: {}
					},
					{
						permission: buildPermission('role.deleted', {
							deletedAt: new Date()
						}),
						config: {}
					}
				]
			}
		})

		const result = await repository.getPermissions('m1')

		expect(Object.keys(result).sort()).toEqual([
			'membership.create',
			'role.view'
		])
		expect(result['membership.create'].config).toEqual({ limit: 5 })
	})
})
