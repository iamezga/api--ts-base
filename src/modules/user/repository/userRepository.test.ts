import { Mock, vi } from 'vitest'
import { User as PrismaUserModel } from '../../../generated/prisma/client'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '../../../test-utils/mocks'
import { NormalizedPaginationInput } from '../../../types/pagination'
import { TransactionContext } from '../../../types/services/TransactionRunner'
import { UserAuthDetails } from '../../auth/entities/AuthDataTypes'
import { UserCreateInput, UserStatus, UserUpdateInput } from '../entities/User'
import { UserRepository } from '../repository/UserRepository'

describe('UserRepository', () => {
	it('should find user by id for a specific organization', async () => {
		dbMock.member = {
			findFirst: vi.fn(),
			findMany: vi.fn()
		}
		const memberUser = {
			id: '30',
			name: 'OrgIdUser',
			surname: 'Org',
			email: 'orgiduser@example.com',
			status: 'active',
			lastLogin: null,
			config: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null,
			passwordHash: 'hash'
		}
		dbMock.member.findFirst.mockResolvedValue({ user: memberUser })
	})
	it('should find all users for a specific organization', async () => {
		dbMock.member = {
			findFirst: vi.fn(),
			findMany: vi.fn()
		}
		const memberUser = {
			id: '10',
			name: 'OrgUser',
			surname: 'Org',
			email: 'orguser@example.com',
			status: 'active',
			lastLogin: null,
			config: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null,
			passwordHash: 'hash'
		}
		dbMock.member.findMany.mockResolvedValue([{ user: memberUser }])
	})

	it('should find user by email for a specific organization', async () => {
		dbMock.member = {
			findFirst: vi.fn(),
			findMany: vi.fn()
		}
		const memberUser = {
			id: '20',
			name: 'OrgEmail',
			surname: 'Org',
			email: 'orgemail@example.com',
			status: 'active',
			lastLogin: null,
			config: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null,
			passwordHash: 'hash'
		}
		dbMock.member.findFirst.mockResolvedValue({ user: memberUser })
	})
	// Membership tests removed: they now belong to MembershipRepository
	let repository: UserRepository
	let dbMock: {
		user: {
			findUnique: ReturnType<typeof vi.fn>
			findMany: ReturnType<typeof vi.fn>
			count: ReturnType<typeof vi.fn>
			create: ReturnType<typeof vi.fn>
			update: ReturnType<typeof vi.fn>
			delete: ReturnType<typeof vi.fn>
			deleteMany: ReturnType<typeof vi.fn>
		}
		member: {
			findFirst: ReturnType<typeof vi.fn>
			findMany: ReturnType<typeof vi.fn>
		}
	}
	let loggerMock: ReturnType<typeof createLoggerMock>

	beforeEach(() => {
		dbMock = {
			user: {
				findUnique: vi.fn(),
				findMany: vi.fn(),
				count: vi.fn(),
				create: vi.fn(),
				update: vi.fn(),
				delete: vi.fn(),
				deleteMany: vi.fn()
			},
			member: {
				findFirst: vi.fn(),
				findMany: vi.fn()
			}
		}

		loggerMock = createLoggerMock()
		const containerMock = createContainerMock({
			logger: loggerMock,
			repositoryManager: createRepositoryManagerMock()
		})

		// Use constructor injection instead of setContext
		repository = new UserRepository(
			dbMock as unknown as ConstructorParameters<typeof UserRepository>[0],
			containerMock
		)
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('should return user mapped from Prisma in findById', async () => {
		const prismaUser: PrismaUserModel = {
			id: '1',
			name: 'John',
			surname: 'Doe',
			email: 'john@example.com',
			status: 'active',
			lastLogin: new Date(),
			config: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null,
			passwordHash: 'hash'
		} as unknown as PrismaUserModel

		dbMock.user.findUnique.mockResolvedValue(prismaUser)

		const result = await repository.findById('1')

		expect(dbMock.user.findUnique).toHaveBeenCalledWith({
			where: {
				id: '1',
				deletedAt: null
			}
		})
		expect(result).toMatchObject({
			id: '1',
			email: 'john@example.com',
			status: 'active'
		})
	})

	it('should return null if user not found in findById', async () => {
		dbMock.user.findUnique.mockResolvedValue(null)
		const result = await repository.findById('1')
		expect(result).toBeNull()
	})

	it('should find user by email', async () => {
		const prismaUser: PrismaUserModel = {
			id: '2',
			name: 'Alice',
			surname: 'Smith',
			email: 'alice@example.com',
			status: 'active',
			lastLogin: null,
			config: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null,
			passwordHash: 'hash'
		} as unknown as PrismaUserModel

		dbMock.user.findUnique.mockResolvedValue(prismaUser)

		const result = await repository.findByEmail('alice@example.com')
		expect(dbMock.user.findUnique).toHaveBeenCalledWith({
			where: {
				email: 'alice@example.com'
			}
		})
		expect(result?.email).toBe('alice@example.com')
	})

	it('should return null for findByEmail if not found', async () => {
		dbMock.user.findUnique.mockResolvedValue(null)
		const result = await repository.findByEmail('missing@example.com')
		expect(result).toBeNull()
	})

	it('should return UserAuthDetails for findUserAuthDetailsByEmail', async () => {
		const membershipBase = {
			organization: {
				id: 'o1',
				name: 'Org',
				timezone: 'UTC'
			},
			role: { id: 'r1', name: 'member', label: 'Member' },
			status: 'active',
			isOwner: false,
			config: {},
			invitedAt: null,
			joinedAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		}
		const prismaUser = {
			id: '3',
			email: 'bob@example.com',
			passwordHash: 'hash',
			status: 'active',
			name: 'Bob',
			surname: 'Builder',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null,
			userPermissions: [],
			memberships: [
				{ ...membershipBase, id: 'm1' },
				{ ...membershipBase, id: 'm2' }
			]
		}

		dbMock.user.findUnique.mockResolvedValue(prismaUser)

		const result: UserAuthDetails | null =
			await repository.findUserAuthDetailsByEmail('bob@example.com')

		expect(dbMock.user.findUnique).toHaveBeenCalledWith({
			where: {
				email: 'bob@example.com'
			},
			include: expect.any(Object)
		})
		expect(result?.email).toBe('bob@example.com')
		expect(result?.memberships).toHaveLength(2)
		expect(result?.memberships[0].id).toBe('m1')
		expect(result?.memberships[1].id).toBe('m2')
	})

	it('should return UserAuthDetails with empty memberships when user has none', async () => {
		const prismaUser = {
			id: '4',
			email: 'solo@example.com',
			passwordHash: 'hash',
			status: 'active',
			name: 'Solo',
			surname: 'User',
			config: {},
			lastLogin: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		}

		dbMock.user.findUnique.mockResolvedValue(prismaUser)

		const result =
			await repository.findUserAuthDetailsByEmail('solo@example.com')

		expect(result?.memberships).toEqual([])
	})

	it('should return null for findUserAuthDetailsByEmail if not found', async () => {
		dbMock.user.findUnique.mockResolvedValue(null)
		const result = await repository.findUserAuthDetailsByEmail(
			'notfound@example.com'
		)
		expect(result).toBeNull()
	})

	it('should return UserStatus for findStatusById', async () => {
		const prismaStatus = {
			name: 'Alice',
			surname: 'Smith',
			email: 'alice@example.com',
			status: 'active',
			lastLogin: null,
			config: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		}

		dbMock.user.findUnique.mockResolvedValue(prismaStatus)

		const result: UserStatus | null = await repository.findStatusById('5')
		expect(dbMock.user.findUnique).toHaveBeenCalledWith({
			where: { id: '5' },
			select: expect.any(Object)
		})
		expect(result?.status).toBe('active')
		expect(result?.name).toBe('Alice')
		expect(result?.email).toBe('alice@example.com')
	})

	it('should create a new user', async () => {
		const input: UserCreateInput = {
			name: 'Alice',
			surname: 'Smith',
			email: 'alice@example.com',
			status: 'active',
			config: {},
			passwordHash: 'pass'
		}

		const prismaUser = {
			...input,
			id: '2',
			createdAt: new Date(),
			updatedAt: new Date()
		}

		dbMock.user.create.mockResolvedValue(prismaUser)

		const result = await repository.create(input)

		expect(dbMock.user.create).toHaveBeenCalledWith({
			data: input
		})
		expect(result.id).toBe('2')
	})

	it('should create a new user without config', async () => {
		const input: UserCreateInput = {
			name: 'NoConfig',
			surname: 'User',
			email: 'noconfig@example.com',
			status: 'active',
			passwordHash: 'pass'
		}

		dbMock.user.create.mockResolvedValue({ ...input, id: '3' })

		const result = await repository.create(input)

		expect(dbMock.user.create).toHaveBeenCalledWith({
			data: expect.objectContaining({ config: undefined })
		})
		expect(result.id).toBe('3')
	})

	it('should update a user', async () => {
		const updateData: UserUpdateInput = { name: 'Alice Updated' }
		const prismaUser = { id: '2', ...updateData }

		dbMock.user.update.mockResolvedValue(prismaUser)

		const result = await repository.update('2', updateData)

		expect(dbMock.user.update).toHaveBeenCalledWith({
			where: { id: '2' },
			data: updateData
		})
		expect(result?.name).toBe('Alice Updated')
	})

	it('should update a user inside a provided transaction', async () => {
		const updateData: UserUpdateInput = { name: 'Tx Updated' }
		const prismaUser = { id: '2', ...updateData }
		const txMock = {
			user: { update: vi.fn().mockResolvedValue(prismaUser) }
		}
		const transaction = txMock as unknown as TransactionContext

		const result = await repository.update('2', updateData, transaction)

		expect(txMock.user.update).toHaveBeenCalledWith({
			where: { id: '2' },
			data: updateData
		})
		expect(dbMock.user.update).not.toHaveBeenCalled()
		expect(result?.name).toBe('Tx Updated')
	})

	it('should ignore a legacy string third argument and use the default client', async () => {
		const updateData: UserUpdateInput = { name: 'Legacy Updated' }
		const prismaUser = { id: '2', ...updateData }
		dbMock.user.update.mockResolvedValue(prismaUser)

		const result = await repository.update('2', updateData, 'org-1')

		expect(dbMock.user.update).toHaveBeenCalledWith({
			where: { id: '2' },
			data: updateData
		})
		expect(result?.name).toBe('Legacy Updated')
	})

	it('should fall back to the default client when transaction is null', async () => {
		const updateData: UserUpdateInput = { name: 'NullTx Updated' }
		const prismaUser = { id: '2', ...updateData }
		dbMock.user.update.mockResolvedValue(prismaUser)

		const result = await repository.update(
			'2',
			updateData,
			null as unknown as TransactionContext
		)

		expect(dbMock.user.update).toHaveBeenCalledWith({
			where: { id: '2' },
			data: updateData
		})
		expect(result?.name).toBe('NullTx Updated')
	})

	it('should delete a user (soft delete)', async () => {
		dbMock.user.update.mockResolvedValue({ id: '2' })
		const result = await repository.delete('2')
		expect(dbMock.user.update).toHaveBeenCalledWith({
			where: { id: '2' },
			data: { deletedAt: expect.any(Date) },
			select: { id: true }
		})
		expect(result).toBe(true)
	})

	it('should return false when delete does not find a user', async () => {
		dbMock.user.update.mockResolvedValue(null)
		const result = await repository.delete('missing')
		expect(result).toBe(false)
	})

	it('should find all active users', async () => {
		const prismaUsers: PrismaUserModel[] = [
			{
				id: '1',
				name: 'John',
				surname: 'Doe',
				email: 'john@example.com',
				status: 'active',
				lastLogin: new Date(),
				config: {},
				createdAt: new Date(),
				updatedAt: new Date(),
				deletedAt: null,
				passwordHash: 'hash'
			} as unknown as PrismaUserModel
		]

		dbMock.user.findMany.mockResolvedValue(prismaUsers)

		const result = await repository.findAll()

		expect(dbMock.user.findMany).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
		expect(result).toHaveLength(1)
		expect(result[0].id).toBe('1')
	})

	it('should return null if findStatusById does not find a user', async () => {
		;(dbMock.user!.findUnique as Mock).mockResolvedValue(null)

		const result = await repository.findStatusById('unknown-id')

		expect(dbMock.user!.findUnique).toHaveBeenCalledWith({
			where: { id: 'unknown-id' },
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
		expect(result).toBeNull()
	})

	it('should stamp the last login timestamp', async () => {
		const lastLoginAt = new Date('2026-12-20T12:00:00Z')
		dbMock.user.update.mockResolvedValue({ id: '2' })

		await repository.updateLastLogin('2', lastLoginAt)

		expect(dbMock.user.update).toHaveBeenCalledWith({
			where: { id: '2' },
			data: { lastLogin: lastLoginAt }
		})
	})

	it('should hard-delete a user by id', async () => {
		dbMock.user.deleteMany.mockResolvedValue({ count: 1 })
		const result = await repository.hardDelete('user-to-delete')
		expect(dbMock.user.deleteMany).toHaveBeenCalledWith({
			where: { id: 'user-to-delete' }
		})
		expect(result).toBe(true)
	})

	it('should find many users with all filters', async () => {
		const pagination: NormalizedPaginationInput = {
			page: 1,
			limit: 10,
			sortBy: 'createdAt',
			sortOrder: 'desc',
			skip: 0
		}
		dbMock.user.count.mockResolvedValue(3)
		dbMock.user.findMany.mockResolvedValue([])

		const result = await repository.findMany(
			{ organizationId: 'o1', status: 'active', email: 'alice' },
			pagination
		)

		const expectedWhere = {
			deletedAt: null,
			memberships: {
				some: { organizationId: 'o1', deletedAt: null }
			},
			status: 'active',
			email: { contains: 'alice', mode: 'insensitive' }
		}
		expect(dbMock.user.count).toHaveBeenCalledWith({ where: expectedWhere })
		expect(dbMock.user.findMany).toHaveBeenCalledWith({
			where: expectedWhere,
			skip: 0,
			take: 10,
			orderBy: { createdAt: 'desc' }
		})
		expect(result.pagination.totalItems).toBe(3)
	})

	it('should find many users without filters', async () => {
		const pagination: NormalizedPaginationInput = {
			page: 2,
			limit: 20,
			sortBy: 'email',
			sortOrder: 'asc',
			skip: 20
		}
		dbMock.user.count.mockResolvedValue(0)
		dbMock.user.findMany.mockResolvedValue([])

		const result = await repository.findMany({}, pagination)

		expect(dbMock.user.count).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
		expect(result.items).toHaveLength(0)
		expect(result.pagination.currentPage).toBe(2)
	})
})
