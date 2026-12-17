import { Mock, vi } from 'vitest'
import { BadRequestError, NotFoundError } from '../../../errors'
import { Prisma } from '../../../generated/prisma/client'
import { DatabaseClientsMap } from '../../../infrastructure/databaseManager'
import {
	createContainerMock,
	createLoggerMock
} from '../../../test-utils/mocks'
import { NormalizedPaginationInput } from '../../../types/pagination'
import { ModuleRepository } from '../repository/ModuleRepository'

describe('ModuleRepository', () => {
	let repository: ModuleRepository
	let dbMock: Partial<DatabaseClientsMap['postgres']>
	let loggerMock: ReturnType<typeof createLoggerMock>

	const mockModule = {
		id: 'mod1',
		key: 'users',
		label: 'User Management',
		active: true,
		createdAt: new Date(),
		updatedAt: new Date(),
		deletedAt: null
	}

	const pagination: NormalizedPaginationInput = {
		page: 1,
		limit: 10,
		sortBy: 'key',
		sortOrder: 'asc',
		skip: 0
	}

	beforeEach(() => {
		dbMock = {
			module: {
				findFirst: vi.fn(),
				findMany: vi.fn(),
				count: vi.fn(),
				create: vi.fn(),
				update: vi.fn()
			} as unknown as DatabaseClientsMap['postgres']['module']
		}
		loggerMock = createLoggerMock()
		const containerMock = createContainerMock({ logger: loggerMock })
		repository = new ModuleRepository(
			dbMock as unknown as DatabaseClientsMap['postgres'],
			containerMock
		)
	})

	it('should return module by id', async () => {
		;(dbMock.module!.findFirst as Mock).mockResolvedValue(mockModule)

		const result = await repository.findById('mod1')

		expect(dbMock.module!.findFirst).toHaveBeenCalledWith({
			where: { id: 'mod1', deletedAt: null }
		})
		expect(result).toEqual(mockModule)
	})

	it('should return null if module not found by id', async () => {
		;(dbMock.module!.findFirst as Mock).mockResolvedValue(null)

		expect(await repository.findById('missing')).toBeNull()
	})

	it('should return module by key', async () => {
		;(dbMock.module!.findFirst as Mock).mockResolvedValue(mockModule)

		const result = await repository.findByKey('users')

		expect(dbMock.module!.findFirst).toHaveBeenCalledWith({
			where: { key: 'users', deletedAt: null }
		})
		expect(result?.key).toBe('users')
	})

	it('should return null if module not found by key', async () => {
		;(dbMock.module!.findFirst as Mock).mockResolvedValue(null)

		expect(await repository.findByKey('missing')).toBeNull()
	})

	it('should create a module', async () => {
		;(dbMock.module!.create as Mock).mockResolvedValue(mockModule)

		const result = await repository.create({
			key: 'users',
			label: 'User Management',
			active: true
		})

		expect(dbMock.module!.create).toHaveBeenCalledWith({
			data: { key: 'users', label: 'User Management', active: true }
		})
		expect(result.id).toBe('mod1')
	})

	it('should map duplicate key constraint to BadRequestError on create', async () => {
		const error = new Prisma.PrismaClientKnownRequestError('constraint', {
			code: 'P2002',
			clientVersion: 'test'
		})
		;(dbMock.module!.create as Mock).mockRejectedValue(error)

		await expect(
			repository.create({ key: 'users', label: 'User Management' })
		).rejects.toBeInstanceOf(BadRequestError)
	})

	it('should rethrow unexpected errors on create', async () => {
		const error = new Error('database unavailable')
		;(dbMock.module!.create as Mock).mockRejectedValue(error)

		await expect(
			repository.create({ key: 'users', label: 'User Management' })
		).rejects.toBe(error)
	})

	it('should update a module', async () => {
		;(dbMock.module!.update as Mock).mockResolvedValue({
			...mockModule,
			label: 'Updated'
		})

		const result = await repository.update('mod1', { label: 'Updated' })

		expect(dbMock.module!.update).toHaveBeenCalledWith({
			where: { id: 'mod1', deletedAt: null },
			data: { label: 'Updated' }
		})
		expect(result.label).toBe('Updated')
	})

	it('should map missing record to NotFoundError on update', async () => {
		const error = new Prisma.PrismaClientKnownRequestError('missing', {
			code: 'P2025',
			clientVersion: 'test'
		})
		;(dbMock.module!.update as Mock).mockRejectedValue(error)

		await expect(
			repository.update('missing', { label: 'X' })
		).rejects.toBeInstanceOf(NotFoundError)
	})

	it('should rethrow unexpected errors on update', async () => {
		const error = new Error('database unavailable')
		;(dbMock.module!.update as Mock).mockRejectedValue(error)

		await expect(repository.update('mod1', { label: 'X' })).rejects.toBe(error)
	})

	it('should soft-delete a module', async () => {
		;(dbMock.module!.update as Mock).mockResolvedValue({ id: 'mod1' })

		const result = await repository.delete('mod1')

		expect(dbMock.module!.update).toHaveBeenCalledWith({
			where: { id: 'mod1', deletedAt: null },
			data: { deletedAt: expect.any(Date) },
			select: { id: true }
		})
		expect(result).toBe(true)
	})

	it('should map missing record to NotFoundError on delete', async () => {
		const error = new Prisma.PrismaClientKnownRequestError('missing', {
			code: 'P2025',
			clientVersion: 'test'
		})
		;(dbMock.module!.update as Mock).mockRejectedValue(error)

		await expect(repository.delete('missing')).rejects.toBeInstanceOf(
			NotFoundError
		)
	})

	it('should rethrow unexpected errors on delete', async () => {
		const error = new Error('database unavailable')
		;(dbMock.module!.update as Mock).mockRejectedValue(error)

		await expect(repository.delete('mod1')).rejects.toBe(error)
	})

	it('should find all active modules', async () => {
		;(dbMock.module!.findMany as Mock).mockResolvedValue([mockModule])

		const result = await repository.findAll()

		expect(dbMock.module!.findMany).toHaveBeenCalledWith({
			where: { active: true, deletedAt: null }
		})
		expect(result).toHaveLength(1)
		expect(result[0].id).toBe('mod1')
	})

	it('should find many modules with all filters', async () => {
		;(dbMock.module!.count as Mock).mockResolvedValue(5)
		;(dbMock.module!.findMany as Mock).mockResolvedValue([mockModule])

		const result = await repository.findMany(
			{ active: false, key: 'user' },
			pagination
		)

		const expectedWhere = {
			deletedAt: null,
			active: false,
			key: { contains: 'user', mode: 'insensitive' }
		}
		expect(dbMock.module!.count).toHaveBeenCalledWith({ where: expectedWhere })
		expect(dbMock.module!.findMany).toHaveBeenCalledWith({
			where: expectedWhere,
			skip: 0,
			take: 10,
			orderBy: { key: 'asc' }
		})
		expect(result.items).toHaveLength(1)
		expect(result.pagination.totalItems).toBe(5)
	})

	it('should find many modules without filters', async () => {
		;(dbMock.module!.count as Mock).mockResolvedValue(0)
		;(dbMock.module!.findMany as Mock).mockResolvedValue([])

		const result = await repository.findMany({}, pagination)

		expect(dbMock.module!.count).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
		expect(result.items).toHaveLength(0)
	})
})
