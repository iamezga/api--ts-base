import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { createContainerMock, createLoggerMock } from '@/test-utils/mocks'
import { NormalizedPaginationInput } from '@/types/pagination'
import { vi } from 'vitest'
import { Task } from '../entities/Task'
import { TaskRepository } from './TaskRepository'

describe('TaskRepository', () => {
	const taskDb = {
		findFirst: vi.fn(),
		findMany: vi.fn(),
		count: vi.fn(),
		create: vi.fn(),
		update: vi.fn(),
		updateMany: vi.fn()
	}
	const pagination: NormalizedPaginationInput = {
		page: 2,
		limit: 10,
		sortBy: 'createdAt',
		sortOrder: 'desc',
		skip: 10
	}
	const task: Task = {
		id: 'task-1',
		organizationId: 'org-1',
		title: 'Prepare release',
		description: null,
		status: 'PENDING',
		dueDate: null,
		createdAt: new Date('2026-01-01'),
		updatedAt: new Date('2026-01-01'),
		deletedAt: null
	}
	let repository: TaskRepository

	beforeEach(() => {
		vi.clearAllMocks()
		const container = createContainerMock({ logger: createLoggerMock() })
		repository = new TaskRepository(
			{ task: taskDb } as unknown as DatabaseClientsMap['postgres'],
			container
		)
	})

	it('scopes lookups to the organization', async () => {
		taskDb.findFirst.mockResolvedValue(task)

		await expect(repository.findById('task-1', 'org-1')).resolves.toEqual(task)
		expect(taskDb.findFirst).toHaveBeenCalledWith({
			where: { id: 'task-1', deletedAt: null, organizationId: 'org-1' }
		})
	})

	it('returns null when the task does not exist', async () => {
		taskDb.findFirst.mockResolvedValue(null)

		await expect(repository.findById('missing', 'org-1')).resolves.toBeNull()
	})

	it('looks up a task without organization scope', async () => {
		taskDb.findFirst.mockResolvedValue(task)

		await repository.findById('task-1')
		expect(taskDb.findFirst).toHaveBeenCalledWith({
			where: { id: 'task-1', deletedAt: null }
		})
	})

	it('creates a task', async () => {
		taskDb.create.mockResolvedValue(task)
		const input = {
			organizationId: 'org-1',
			title: 'Prepare release'
		}

		await expect(repository.create(input)).resolves.toEqual(task)
		expect(taskDb.create).toHaveBeenCalledWith({ data: input })
	})

	it('returns paginated tasks with tenant and content filters', async () => {
		taskDb.count.mockResolvedValue(1)
		taskDb.findMany.mockResolvedValue([task])

		const result = await repository.findMany(
			{
				organizationId: 'org-1',
				title: 'release',
				status: 'PENDING'
			},
			pagination
		)

		expect(taskDb.count).toHaveBeenCalledWith({
			where: {
				deletedAt: null,
				organizationId: 'org-1',
				title: { contains: 'release', mode: 'insensitive' },
				status: 'PENDING'
			}
		})
		expect(taskDb.findMany).toHaveBeenCalledWith({
			where: {
				deletedAt: null,
				organizationId: 'org-1',
				title: { contains: 'release', mode: 'insensitive' },
				status: 'PENDING'
			},
			skip: 10,
			take: 10,
			orderBy: { createdAt: 'desc' }
		})
		expect(result.items).toEqual([task])
		expect(result.pagination.totalItems).toBe(1)
	})

	it('updates a task scoped to the organization', async () => {
		const input = { status: 'COMPLETED' as const }
		taskDb.update.mockResolvedValue({ ...task, status: 'COMPLETED' })

		const result = await repository.update('task-1', input, 'org-1')

		expect(taskDb.update).toHaveBeenCalledWith({
			where: { id: 'task-1', organizationId: 'org-1' },
			data: input
		})
		expect(result.status).toBe('COMPLETED')
	})

	it('updates a task without organization scope', async () => {
		const input = { title: 'New title' }
		taskDb.update.mockResolvedValue(task)

		await repository.update('task-1', input)
		expect(taskDb.update).toHaveBeenCalledWith({
			where: { id: 'task-1' },
			data: input
		})
	})

	it('lists active tasks with and without organization scope', async () => {
		taskDb.findMany.mockResolvedValue([task])

		await expect(repository.findAll('org-1')).resolves.toEqual([task])
		expect(taskDb.findMany).toHaveBeenCalledWith({
			where: { deletedAt: null, organizationId: 'org-1' }
		})

		await expect(repository.findAll()).resolves.toEqual([task])
		expect(taskDb.findMany).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
	})

	it('returns paginated tasks with only the deletedAt filter when no filters are given', async () => {
		taskDb.count.mockResolvedValue(0)
		taskDb.findMany.mockResolvedValue([])

		const result = await repository.findMany({}, pagination)

		expect(taskDb.count).toHaveBeenCalledWith({
			where: { deletedAt: null }
		})
		expect(result.items).toEqual([])
	})

	it('soft-deletes only an active task in the organization', async () => {
		taskDb.updateMany.mockResolvedValue({ count: 1 })

		await expect(repository.delete('task-1', 'org-1')).resolves.toBe(true)
		expect(taskDb.updateMany).toHaveBeenCalledWith({
			where: {
				id: 'task-1',
				organizationId: 'org-1',
				deletedAt: null
			},
			data: { deletedAt: expect.any(Date) }
		})
	})

	it('returns false when the task is already deleted or missing', async () => {
		taskDb.updateMany.mockResolvedValue({ count: 0 })

		await expect(repository.delete('task-1', 'org-1')).resolves.toBe(false)
	})

	it('soft-deletes a task without organization scope', async () => {
		taskDb.updateMany.mockResolvedValue({ count: 1 })

		await expect(repository.delete('task-1')).resolves.toBe(true)
		expect(taskDb.updateMany).toHaveBeenCalledWith({
			where: { id: 'task-1', deletedAt: null },
			data: { deletedAt: expect.any(Date) }
		})
	})
})
