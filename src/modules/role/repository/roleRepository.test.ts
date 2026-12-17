import { vi } from 'vitest'
import { BadRequestError, NotFoundError } from '../../../errors'
import { DependencyContainer } from '../../../types/core/dependencyContainer'
import { NormalizedPaginationInput } from '../../../types/pagination'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '../../../test-utils/mocks'
import { Role } from '../entities/Role'
import { RoleRepository } from '../repository/RoleRepository'

describe('RoleRepository', () => {
	let repository: RoleRepository
	let dbMock: {
		role: {
			findFirst: ReturnType<typeof vi.fn>
			findMany: ReturnType<typeof vi.fn>
			count: ReturnType<typeof vi.fn>
			create: ReturnType<typeof vi.fn>
			update: ReturnType<typeof vi.fn>
		}
		rolePermission: {
			updateMany: ReturnType<typeof vi.fn>
			createMany: ReturnType<typeof vi.fn>
		}
		$transaction: ReturnType<typeof vi.fn>
	}
	let permissionRepoMock: { findByKeys: ReturnType<typeof vi.fn> }
	let containerMock: DependencyContainer

	const prismaRole = {
		id: 'r1',
		organizationId: 'org-1',
		name: 'admin',
		label: 'Administrator',
		description: 'Full access',
		active: true,
		config: {},
		createdAt: new Date(),
		updatedAt: new Date(),
		deletedAt: null
	}

	const domainRole: Role = {
		id: 'r1',
		organizationId: 'org-1',
		name: 'admin',
		label: 'Administrator',
		description: 'Full access',
		active: true,
		config: {},
		createdAt: prismaRole.createdAt,
		updatedAt: prismaRole.updatedAt,
		deletedAt: null
	}

	beforeEach(() => {
		dbMock = {
			role: {
				findFirst: vi.fn(),
				findMany: vi.fn(),
				count: vi.fn(),
				create: vi.fn(),
				update: vi.fn()
			},
			rolePermission: {
				updateMany: vi.fn(),
				createMany: vi.fn()
			},
			$transaction: vi.fn()
		}
		permissionRepoMock = { findByKeys: vi.fn() }
		containerMock = createContainerMock({
			logger: createLoggerMock(),
			repositoryManager: createRepositoryManagerMock({
				permission: permissionRepoMock
			})
		})
		repository = new RoleRepository(
			dbMock as unknown as ConstructorParameters<typeof RoleRepository>[0],
			containerMock
		)
	})

	it('should find a role by id', async () => {
		dbMock.role.findFirst.mockResolvedValue(prismaRole)

		const result = await repository.findById('r1')

		expect(dbMock.role.findFirst).toHaveBeenCalledWith({
			where: { id: 'r1', deletedAt: null }
		})
		expect(result).toEqual(domainRole)
	})

	it('should scope findById by organizationId when provided', async () => {
		dbMock.role.findFirst.mockResolvedValue(prismaRole)

		await repository.findById('r1', 'org-1')

		expect(dbMock.role.findFirst).toHaveBeenCalledWith({
			where: { id: 'r1', deletedAt: null, organizationId: 'org-1' }
		})
	})

	it('should return null when findById finds nothing', async () => {
		dbMock.role.findFirst.mockResolvedValue(null)
		expect(await repository.findById('missing')).toBeNull()
	})

	it('should create a role without permissions', async () => {
		dbMock.role.create.mockResolvedValue(prismaRole)

		const result = await repository.create({
			organizationId: 'org-1',
			name: 'admin',
			label: 'Administrator'
		})

		expect(dbMock.role.create).toHaveBeenCalledWith({
			data: expect.objectContaining({
				name: 'admin',
				label: 'Administrator',
				organization: { connect: { id: 'org-1' } }
			})
		})
		expect(result.id).toBe('r1')
	})

	it('should create a role with permissions', async () => {
		dbMock.role.create.mockResolvedValue(prismaRole)
		permissionRepoMock.findByKeys.mockResolvedValue([
			{ id: 'p1', key: 'user.read' }
		])

		await repository.create({
			organizationId: 'org-1',
			name: 'admin',
			label: 'Administrator',
			permissionKeys: ['user.read']
		})

		expect(permissionRepoMock.findByKeys).toHaveBeenCalledWith(['user.read'])
		expect(dbMock.role.create).toHaveBeenCalledWith({
			data: expect.objectContaining({
				permissions: {
					create: [{ permissionId: 'p1', config: {} }]
				}
			})
		})
	})

	it('should reject create when a permission key is invalid', async () => {
		permissionRepoMock.findByKeys.mockResolvedValue([])

		await expect(
			repository.create({
				organizationId: 'org-1',
				name: 'admin',
				label: 'Administrator',
				permissionKeys: ['missing.key']
			})
		).rejects.toThrow('One or more permission keys are invalid')
		expect(dbMock.role.create).not.toHaveBeenCalled()
	})

	it('should update a role', async () => {
		dbMock.role.update.mockResolvedValue(prismaRole)

		await repository.update('r1', { label: 'Admin' }, 'org-1')

		expect(dbMock.role.update).toHaveBeenCalledWith({
			where: { id: 'r1', organizationId: 'org-1' },
			data: expect.objectContaining({ label: 'Admin' })
		})
	})

	it('should upsert permissions on update via permissionKeysToAdd', async () => {
		dbMock.role.update.mockResolvedValue(prismaRole)
		permissionRepoMock.findByKeys.mockResolvedValue([
			{ id: 'p1', key: 'user.read' }
		])

		await repository.update('r1', { permissionKeysToAdd: ['user.read'] })

		expect(dbMock.role.update).toHaveBeenCalledWith({
			where: { id: 'r1' },
			data: expect.objectContaining({
				permissions: {
					upsert: [
						{
							where: {
								roleId_permissionId: {
									roleId: 'r1',
									permissionId: 'p1'
								}
							},
							update: { deletedAt: null },
							create: { permissionId: 'p1', config: {} }
						}
					]
				}
			})
		})
	})

	it('should soft-delete role permissions on permissionKeysToRemove', async () => {
		dbMock.role.update.mockResolvedValue(prismaRole)
		permissionRepoMock.findByKeys.mockResolvedValue([
			{ id: 'p1', key: 'user.read' }
		])

		await repository.update('r1', { permissionKeysToRemove: ['user.read'] })

		expect(dbMock.rolePermission.updateMany).toHaveBeenCalledWith({
			where: {
				roleId: 'r1',
				permissionId: { in: ['p1'] }
			},
			data: { deletedAt: expect.any(Date) }
		})
	})

	it('should delete a role and its permissions in a transaction', async () => {
		const txRole = { update: vi.fn() }
		const txRolePermission = { updateMany: vi.fn() }
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: unknown) => Promise<unknown>) =>
				operation({
					role: txRole,
					rolePermission: txRolePermission
				})
		)

		const result = await repository.delete('r1', 'org-1')

		expect(txRole.update).toHaveBeenCalledWith({
			where: { id: 'r1', organizationId: 'org-1' },
			data: { deletedAt: expect.any(Date) }
		})
		expect(txRolePermission.updateMany).toHaveBeenCalledWith({
			where: { roleId: 'r1' },
			data: { deletedAt: expect.any(Date) }
		})
		expect(result).toBe(true)
	})

	it('should find all active roles scoped by organization', async () => {
		dbMock.role.findMany.mockResolvedValue([prismaRole])

		const result = await repository.findAll('org-1')

		expect(dbMock.role.findMany).toHaveBeenCalledWith({
			where: { active: true, deletedAt: null, organizationId: 'org-1' }
		})
		expect(result).toHaveLength(1)
	})

	it('should find many roles with filters and pagination', async () => {
		const pagination: NormalizedPaginationInput = {
			page: 1,
			limit: 10,
			sortBy: 'name',
			sortOrder: 'asc',
			skip: 0
		}
		dbMock.role.count.mockResolvedValue(1)
		dbMock.role.findMany.mockResolvedValue([prismaRole])

		const result = await repository.findMany(
			{ organizationId: 'org-1', name: 'adm', includeInactive: true },
			pagination
		)

		const where = {
			deletedAt: null,
			organizationId: 'org-1',
			name: { contains: 'adm', mode: 'insensitive' }
		}
		expect(dbMock.role.count).toHaveBeenCalledWith({ where })
		expect(dbMock.role.findMany).toHaveBeenCalledWith({
			where,
			skip: 0,
			take: 10,
			orderBy: { name: 'asc' }
		})
		expect(result.items).toHaveLength(1)
	})

	it('should filter out inactive roles by default in findMany', async () => {
		dbMock.role.count.mockResolvedValue(0)
		dbMock.role.findMany.mockResolvedValue([])

		await repository.findMany(
			{},
			{ page: 1, limit: 10, sortBy: 'name', sortOrder: 'asc', skip: 0 }
		)

		expect(dbMock.role.count).toHaveBeenCalledWith({
			where: { deletedAt: null, active: true }
		})
	})

	it('should find a role with permissions', async () => {
		const prismaRoleWithPermissions = {
			...prismaRole,
			permissions: [
				{
					permission: {
						id: 'p1',
						key: 'user.read',
						label: 'Read users',
						description: null,
						scope: 'MODULE',
						config: {},
						active: true,
						moduleId: null,
						createdAt: new Date(),
						updatedAt: new Date(),
						deletedAt: null
					},
					config: { limit: 5 },
					deletedAt: null
				},
				{
					permission: {
						id: 'p2',
						key: 'user.write',
						label: 'Write users',
						description: null,
						scope: 'MODULE',
						config: {},
						active: false,
						moduleId: null,
						createdAt: new Date(),
						updatedAt: new Date(),
						deletedAt: null
					},
					config: {},
					deletedAt: null
				}
			]
		}
		dbMock.role.findFirst.mockResolvedValue(prismaRoleWithPermissions)

		const result = await repository.findByIdWithPermissions('r1', 'org-1')

		expect(dbMock.role.findFirst).toHaveBeenCalledWith({
			where: { id: 'r1', deletedAt: null, organizationId: 'org-1' },
			include: {
				permissions: {
					where: { deletedAt: null },
					include: { permission: true }
				}
			}
		})
		expect(result?.rolePermissions).toHaveLength(1)
		expect(result?.rolePermissions[0].permission.key).toBe('user.read')
		expect(result?.rolePermissions[0].config).toEqual({ limit: 5 })
	})

	it('should find a role by name within an organization', async () => {
		dbMock.role.findFirst.mockResolvedValue(prismaRole)

		const result = await repository.findByName('admin', 'org-1')

		expect(dbMock.role.findFirst).toHaveBeenCalledWith({
			where: {
				name: 'admin',
				organizationId: 'org-1',
				deletedAt: null
			}
		})
		expect(result).toEqual(domainRole)
	})

	it('should assign permissions to a role', async () => {
		const txRole = { findFirst: vi.fn().mockResolvedValue(prismaRole) }
		const txRolePermission = {
			createMany: vi.fn(),
			updateMany: vi.fn()
		}
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: unknown) => Promise<unknown>) =>
				operation({
					role: txRole,
					rolePermission: txRolePermission
				})
		)

		await repository.assignPermissionsToRole('r1', ['p1', 'p2'], 'org-1')

		expect(txRole.findFirst).toHaveBeenCalledWith({
			where: { id: 'r1', organizationId: 'org-1' }
		})
		expect(txRolePermission.createMany).toHaveBeenCalledWith({
			data: [
				{ roleId: 'r1', permissionId: 'p1', config: {} },
				{ roleId: 'r1', permissionId: 'p2', config: {} }
			],
			skipDuplicates: true
		})
	})

	it('should throw NotFoundError when assigning permissions to a missing role', async () => {
		const txRole = { findFirst: vi.fn().mockResolvedValue(null) }
		const txRolePermission = { createMany: vi.fn(), updateMany: vi.fn() }
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: unknown) => Promise<unknown>) =>
				operation({
					role: txRole,
					rolePermission: txRolePermission
				})
		)

		await expect(
			repository.assignPermissionsToRole('missing', ['p1'])
		).rejects.toThrow(NotFoundError)
		expect(txRolePermission.createMany).not.toHaveBeenCalled()
	})

	it('should remove permissions from a role', async () => {
		const txRole = { findFirst: vi.fn().mockResolvedValue(prismaRole) }
		const txRolePermission = { updateMany: vi.fn() }
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: unknown) => Promise<unknown>) =>
				operation({
					role: txRole,
					rolePermission: txRolePermission
				})
		)

		await repository.removePermissionsFromRole('r1', ['p1'], 'org-1')

		expect(txRolePermission.updateMany).toHaveBeenCalledWith({
			where: {
				roleId: 'r1',
				permissionId: { in: ['p1'] },
				deletedAt: null
			},
			data: { deletedAt: expect.any(Date) }
		})
	})

	it('should create a role without an organization', async () => {
		dbMock.role.create.mockResolvedValue({
			...prismaRole,
			organizationId: null
		})

		await repository.create({ name: 'global-role', label: 'Global' })

		expect(dbMock.role.create).toHaveBeenCalledWith({
			data: expect.objectContaining({
				name: 'global-role',
				organization: undefined
			})
		})
	})

	it('should connect a new organization when updating roleData.organizationId', async () => {
		dbMock.role.update.mockResolvedValue(prismaRole)

		await repository.update('r1', { organizationId: 'org-2' })

		expect(dbMock.role.update).toHaveBeenCalledWith({
			where: { id: 'r1' },
			data: expect.objectContaining({
				organization: { connect: { id: 'org-2' } }
			})
		})
	})

	it('should reject update when a permission key to add is invalid', async () => {
		permissionRepoMock.findByKeys.mockResolvedValue([])

		await expect(
			repository.update('r1', { permissionKeysToAdd: ['missing.key'] })
		).rejects.toThrow(BadRequestError)
		expect(dbMock.role.update).not.toHaveBeenCalled()
	})

	it('should reject update when a permission key to remove is invalid', async () => {
		permissionRepoMock.findByKeys.mockResolvedValue([])

		await expect(
			repository.update('r1', { permissionKeysToRemove: ['missing.key'] })
		).rejects.toThrow(BadRequestError)
		expect(dbMock.role.update).not.toHaveBeenCalled()
	})

	it('should delete a role without an organization scope', async () => {
		const txRole = { update: vi.fn() }
		const txRolePermission = { updateMany: vi.fn() }
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: unknown) => Promise<unknown>) =>
				operation({
					role: txRole,
					rolePermission: txRolePermission
				})
		)

		const result = await repository.delete('r1')

		expect(txRole.update).toHaveBeenCalledWith({
			where: { id: 'r1' },
			data: { deletedAt: expect.any(Date) }
		})
		expect(result).toBe(true)
	})

	it('should find all active roles without an organization scope', async () => {
		dbMock.role.findMany.mockResolvedValue([prismaRole])

		const result = await repository.findAll()

		expect(dbMock.role.findMany).toHaveBeenCalledWith({
			where: { active: true, deletedAt: null }
		})
		expect(result).toHaveLength(1)
	})

	it('should find a role with permissions without an organization scope', async () => {
		dbMock.role.findFirst.mockResolvedValue({
			...prismaRole,
			permissions: []
		})

		const result = await repository.findByIdWithPermissions('r1')

		expect(dbMock.role.findFirst).toHaveBeenCalledWith({
			where: { id: 'r1', deletedAt: null },
			include: {
				permissions: {
					where: { deletedAt: null },
					include: { permission: true }
				}
			}
		})
		expect(result?.id).toBe('r1')
	})

	it('should remove permissions from a role without an organization scope', async () => {
		const txRole = { findFirst: vi.fn().mockResolvedValue(prismaRole) }
		const txRolePermission = { updateMany: vi.fn() }
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: unknown) => Promise<unknown>) =>
				operation({
					role: txRole,
					rolePermission: txRolePermission
				})
		)

		await repository.removePermissionsFromRole('r1', ['p1'])

		expect(txRole.findFirst).toHaveBeenCalledWith({
			where: { id: 'r1' }
		})
		expect(txRolePermission.updateMany).toHaveBeenCalled()
	})

	it('should throw NotFoundError when removing permissions from a missing role', async () => {
		const txRole = { findFirst: vi.fn().mockResolvedValue(null) }
		const txRolePermission = { updateMany: vi.fn() }
		dbMock.$transaction.mockImplementation(
			async (operation: (tx: unknown) => Promise<unknown>) =>
				operation({
					role: txRole,
					rolePermission: txRolePermission
				})
		)

		await expect(
			repository.removePermissionsFromRole('missing', ['p1'])
		).rejects.toThrow(NotFoundError)
		expect(txRolePermission.updateMany).not.toHaveBeenCalled()
	})
})
