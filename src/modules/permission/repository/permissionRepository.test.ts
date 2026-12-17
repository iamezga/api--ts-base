import { Mock, vi } from 'vitest'
import { Permission as PrismaPermissionModel } from '../../../generated/prisma/client'
import { Prisma } from '../../../generated/prisma/client'
import { BadRequestError, NotFoundError } from '../../../errors'
import { DatabaseClientsMap } from '../../../infrastructure/databaseManager'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '../../../test-utils/mocks'
import { DependencyContainer } from '../../../types/core/dependencyContainer'
import {
	Permission,
	PermissionCreateInput,
	PermissionUpdateInput
} from '../entities/Permission'
import { PermissionRepository } from '../repository/PermissionRepository'

describe('PermissionRepository', () => {
	let repository: PermissionRepository
	let dbMock: Partial<DatabaseClientsMap['postgres']>
	let loggerMock: ReturnType<typeof createLoggerMock>
	let containerMock: DependencyContainer

	beforeEach(() => {
		dbMock = {
			permission: {
				findUnique: vi.fn(),
				findMany: vi.fn(),
				count: vi.fn(),
				create: vi.fn(),
				update: vi.fn()
			} as unknown as DatabaseClientsMap['postgres']['permission']
		}

		loggerMock = createLoggerMock()

		containerMock = createContainerMock({
			logger: loggerMock,
			repositoryManager: createRepositoryManagerMock()
		})

		// Use constructor injection instead of setContext
		repository = new PermissionRepository(
			dbMock as unknown as DatabaseClientsMap['postgres'],
			containerMock
		)
	})

	it('should initialize repository and log info', () => {
		expect(loggerMock.debug).toHaveBeenCalledWith(
			'Repository initialized: permission'
		)
	})

	it('should return permission by id', async () => {
		const prismaPermission: PrismaPermissionModel = {
			id: 'p1',
			key: 'CAN_VIEW',
			label: 'Can View',
			description: 'Permission to view',
			active: true,
			config: {},
			moduleId: 'mod1',
			scope: 'GLOBAL',
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		} as unknown as PrismaPermissionModel

		;(dbMock.permission!.findUnique as Mock).mockResolvedValue(prismaPermission)

		const result: Permission | null = await repository.findById('p1')

		expect(dbMock.permission!.findUnique).toHaveBeenCalledWith({
			where: { id: 'p1', deletedAt: null }
		})
		expect(result?.id).toBe('p1')
	})

	it('should return null if permission not found by id', async () => {
		;(dbMock.permission!.findUnique as Mock).mockResolvedValue(null)

		const result = await repository.findById('missing')
		expect(result).toBeNull()
	})

	it('should return permission by key', async () => {
		const prismaPermission: PrismaPermissionModel = {
			id: 'p2',
			key: 'CAN_EDIT',
			label: 'Can Edit',
			description: '',
			active: true,
			config: {},
			moduleId: 'mod1',
			scope: 'GLOBAL',
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		} as unknown as PrismaPermissionModel

		;(dbMock.permission!.findUnique as Mock).mockResolvedValue(prismaPermission)

		const result = await repository.findByKey('CAN_EDIT')
		expect(dbMock.permission!.findUnique).toHaveBeenCalledWith({
			where: { key: 'CAN_EDIT', deletedAt: null }
		})
		expect(result?.key).toBe('CAN_EDIT')
	})

	it('should return null if permission not found by key', async () => {
		;(dbMock.permission!.findUnique as Mock).mockResolvedValue(null)

		const result = await repository.findByKey('NON_EXISTENT_KEY')
		expect(result).toBeNull()
	})

	it('should return permissions by keys', async () => {
		const prismaPermissions: PrismaPermissionModel[] = [
			{
				id: 'p1',
				key: 'CAN_VIEW',
				label: 'View',
				description: '',
				active: true,
				config: {},
				moduleId: 'mod1',
				scope: 'GLOBAL',
				createdAt: new Date(),
				updatedAt: new Date(),
				deletedAt: null
			} as unknown as PrismaPermissionModel,
			{
				id: 'p2',
				key: 'CAN_EDIT',
				label: 'Edit',
				description: '',
				active: true,
				config: {},
				moduleId: 'mod1',
				scope: 'GLOBAL',
				createdAt: new Date(),
				updatedAt: new Date(),
				deletedAt: null
			} as unknown as PrismaPermissionModel
		]

		;(dbMock.permission!.findMany as Mock).mockResolvedValue(prismaPermissions)

		const result = await repository.findByKeys(['CAN_VIEW', 'CAN_EDIT'])
		expect(result).toHaveLength(2)
		expect(dbMock.permission!.findMany).toHaveBeenCalledWith({
			where: {
				key: { in: ['CAN_VIEW', 'CAN_EDIT'] },
				active: true,
				deletedAt: null
			}
		})
	})

	it('should create a permission', async () => {
		const input: PermissionCreateInput = {
			key: 'CAN_DELETE',
			label: 'Delete',
			description: 'Can delete',
			active: true,
			config: {},
			moduleId: 'mod1',
			scope: 'GLOBAL'
		}

		const prismaPermission: PrismaPermissionModel = {
			...input,
			id: 'p3',
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		} as unknown as PrismaPermissionModel

		;(dbMock.permission!.create as Mock).mockResolvedValue(prismaPermission)

		const result = await repository.create(input)
		expect(dbMock.permission!.create).toHaveBeenCalledWith({ data: input })
		expect(result.id).toBe('p3')
	})

	it('should update a permission', async () => {
		const updateData: PermissionUpdateInput = { label: 'Updated Label' }
		const prismaPermission: PrismaPermissionModel = {
			id: 'p3',
			key: 'CAN_DELETE',
			label: 'Updated Label',
			description: '',
			active: true,
			config: {},
			moduleId: 'mod1',
			scope: 'GLOBAL',
			createdAt: new Date(),
			updatedAt: new Date(),
			deletedAt: null
		} as unknown as PrismaPermissionModel

		;(dbMock.permission!.update as Mock).mockResolvedValue(prismaPermission)

		const result = await repository.update('p3', updateData)
		expect(dbMock.permission!.update).toHaveBeenCalledWith({
			where: { id: 'p3', deletedAt: null },
			data: updateData
		})
		expect(result?.label).toBe('Updated Label')
	})

	it('should delete a permission (soft delete)', async () => {
		;(dbMock.permission!.update as Mock).mockResolvedValue({
			id: 'p4'
		} as unknown as { id: string })

		const result = await repository.delete('p4')
		expect(dbMock.permission!.update).toHaveBeenCalledWith({
			where: { id: 'p4', deletedAt: null },
			data: { deletedAt: expect.any(Date) },
			select: { id: true }
		})
		expect(result).toBe(true)
	})

	it('maps unique key and invalid module constraints to bad requests', async () => {
		const error = (code: string) =>
			new Prisma.PrismaClientKnownRequestError('constraint', {
				code,
				clientVersion: 'test'
			})
		;(dbMock.permission!.create as Mock).mockRejectedValueOnce(error('P2002'))
		await expect(
			repository.create({ key: 'x', label: 'X' })
		).rejects.toBeInstanceOf(BadRequestError)
		;(dbMock.permission!.create as Mock).mockRejectedValueOnce(error('P2003'))
		await expect(repository.create({ key: 'x', label: 'X' })).rejects.toThrow(
			'Permission module does not exist'
		)
		;(dbMock.permission!.update as Mock).mockRejectedValueOnce(error('P2002'))
		await expect(
			repository.update('p1', { key: 'taken' })
		).rejects.toBeInstanceOf(BadRequestError)
		;(dbMock.permission!.update as Mock).mockRejectedValueOnce(error('P2003'))
		await expect(
			repository.update('p1', { moduleId: 'missing' })
		).rejects.toBeInstanceOf(BadRequestError)
	})

	it('rethrows Prisma errors with unhandled codes', async () => {
		const createError = new Prisma.PrismaClientKnownRequestError('other', {
			code: 'P2025',
			clientVersion: 'test'
		})
		;(dbMock.permission!.create as Mock).mockRejectedValueOnce(createError)
		await expect(repository.create({ key: 'x', label: 'X' })).rejects.toBe(
			createError
		)

		const deleteError = new Prisma.PrismaClientKnownRequestError('other', {
			code: 'P2002',
			clientVersion: 'test'
		})
		;(dbMock.permission!.update as Mock).mockRejectedValueOnce(deleteError)
		await expect(repository.delete('p1')).rejects.toBe(deleteError)

		const updateError = new Prisma.PrismaClientKnownRequestError('other', {
			code: 'P2010',
			clientVersion: 'test'
		})
		;(dbMock.permission!.update as Mock).mockRejectedValueOnce(updateError)
		await expect(repository.update('p1', { label: 'X' })).rejects.toBe(
			updateError
		)
	})

	it('reports a missing or already deleted permission on update and delete', async () => {
		const error = new Prisma.PrismaClientKnownRequestError('missing', {
			code: 'P2025',
			clientVersion: 'test'
		})
		;(dbMock.permission!.update as Mock).mockRejectedValue(error)
		await expect(
			repository.update('p1', { label: 'X' })
		).rejects.toBeInstanceOf(NotFoundError)
		await expect(repository.delete('p1')).rejects.toBeInstanceOf(NotFoundError)
	})

	it('preserves unexpected database errors', async () => {
		const error = new Error('database unavailable')
		;(dbMock.permission!.create as Mock).mockRejectedValue(error)
		await expect(repository.create({ key: 'x', label: 'X' })).rejects.toBe(
			error
		)
		;(dbMock.permission!.update as Mock).mockRejectedValueOnce(error)
		await expect(repository.update('p1', { label: 'X' })).rejects.toBe(error)
		;(dbMock.permission!.update as Mock).mockRejectedValueOnce(error)
		await expect(repository.delete('p1')).rejects.toBe(error)
	})

	it('should find all active permissions', async () => {
		const prismaPermissions: PrismaPermissionModel[] = [
			{
				id: 'p1',
				key: 'CAN_VIEW',
				label: 'View',
				description: '',
				active: true,
				config: {},
				moduleId: 'mod1',
				scope: 'GLOBAL',
				createdAt: new Date(),
				updatedAt: new Date(),
				deletedAt: null
			} as unknown as PrismaPermissionModel
		]

		;(dbMock.permission!.findMany as Mock).mockResolvedValue(prismaPermissions)

		const result = await repository.findAll()
		expect(dbMock.permission!.findMany).toHaveBeenCalledWith({
			where: { active: true, deletedAt: null }
		})
		expect(result).toHaveLength(1)
		expect(result[0].id).toBe('p1')
	})

	it('paginates non-deleted permissions using the requested filters', async () => {
		;(dbMock.permission!.count as Mock).mockResolvedValue(21)
		;(dbMock.permission!.findMany as Mock).mockResolvedValue([])
		const result = await repository.findMany(
			{ key: 'user', active: false, moduleId: 'module-1' },
			{ page: 2, limit: 10, skip: 10, sortBy: 'key', sortOrder: 'desc' }
		)
		const where = {
			deletedAt: null,
			active: false,
			key: { contains: 'user', mode: 'insensitive' },
			moduleId: 'module-1'
		}
		expect(dbMock.permission!.count).toHaveBeenCalledWith({ where })
		expect(dbMock.permission!.findMany).toHaveBeenCalledWith({
			where,
			skip: 10,
			take: 10,
			orderBy: { key: 'desc' }
		})
		expect(result.pagination).toMatchObject({
			currentPage: 2,
			totalItems: 21,
			totalPages: 3,
			itemsPerPage: 10
		})
	})

	it('paginates with only the default where clause when no filters are given', async () => {
		;(dbMock.permission!.count as Mock).mockResolvedValue(0)
		;(dbMock.permission!.findMany as Mock).mockResolvedValue([])

		await repository.findMany(
			{},
			{ page: 1, limit: 10, skip: 0, sortBy: 'key', sortOrder: 'asc' }
		)

		expect(dbMock.permission!.count).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
		expect(dbMock.permission!.findMany).toHaveBeenCalledWith({
			where: { deletedAt: null },
			skip: 0,
			take: 10,
			orderBy: { key: 'asc' }
		})
	})
})
