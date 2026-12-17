import { NotFoundError } from '@/errors'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'
import { vi } from 'vitest'
import { Task } from '../../entities/Task'
import { TaskDeleteJobInterface } from './TaskDeleteJobInterface'
import { TaskDeleteUseCase } from './TaskDeleteUseCase'

describe('TaskDeleteUseCase', () => {
	const taskRepo = {
		findById: vi.fn(),
		delete: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		createContainerMock({
			logger,
			repositoryManager: createRepositoryManagerMock({ task: taskRepo })
		})

	const makeJob = (
		data: ReturnType<TaskDeleteJobInterface['getData']>
	): TaskDeleteJobInterface =>
		({
			getData: () => data,
			getAttempts: () => 1,
			getUser: () => ({
				id: 'user-1',
				membership: {
					id: 'membership-1',
					organization: {
						id: 'org-1',
						name: 'Acme',
						timezone: 'UTC'
					},
					role: {
						id: 'role-1',
						name: 'admin',
						label: 'Admin'
					},
					permissions: { 'task.delete': {} }
				}
			}),
			logger
		}) as unknown as TaskDeleteJobInterface

	const task: Task = {
		id: 'task-1',
		organizationId: 'org-1',
		title: 'Prepare release',
		description: 'Ship the next version',
		status: 'PENDING',
		dueDate: new Date('2026-12-10'),
		createdAt: new Date('2026-12-04'),
		updatedAt: new Date('2026-12-04'),
		deletedAt: null
	}

	beforeEach(() => {
		resetTestSingletons()
		vi.clearAllMocks()
	})

	afterEach(() => {
		resetTestSingletons()
	})

	it('has the task.delete permission', () => {
		expect(TaskDeleteUseCase.permission).toBe('task.delete')
	})

	it('deletes a task scoped to the active organization', async () => {
		taskRepo.findById.mockResolvedValue(task)
		taskRepo.delete.mockResolvedValue(true)

		const result = await new TaskDeleteUseCase(makeContainer()).run(
			makeJob({ id: 'task-1' })
		)

		expect(taskRepo.findById).toHaveBeenCalledWith('task-1', 'org-1')
		expect(taskRepo.delete).toHaveBeenCalledWith('task-1', 'org-1')
		expect(result.data).toEqual({ deleted: true })
	})

	it('does not delete a task from another organization', async () => {
		taskRepo.findById.mockResolvedValue(null)

		await expect(
			new TaskDeleteUseCase(makeContainer()).run(makeJob({ id: 'other-task' }))
		).rejects.toBeInstanceOf(NotFoundError)

		expect(taskRepo.findById).toHaveBeenCalledWith('other-task', 'org-1')
		expect(taskRepo.delete).not.toHaveBeenCalled()
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'task.delete': true } }
			})
		} as unknown as TaskDeleteJobInterface

		const result = await TaskDeleteUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'task.delete' })
	})
})
