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
import { TaskGetJobInterface } from './TaskGetJobInterface'
import { TaskGetUseCase } from './TaskGetUseCase'

describe('TaskGetUseCase', () => {
	const taskRepo = {
		findById: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		createContainerMock({
			logger,
			repositoryManager: createRepositoryManagerMock({ task: taskRepo })
		})

	const makeJob = (
		data: ReturnType<TaskGetJobInterface['getData']>
	): TaskGetJobInterface =>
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
					permissions: { 'task.get': {} }
				}
			}),
			logger
		}) as unknown as TaskGetJobInterface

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

	it('has the task.get permission', () => {
		expect(TaskGetUseCase.permission).toBe('task.get')
	})

	it('gets a task scoped to the active organization', async () => {
		taskRepo.findById.mockResolvedValue(task)

		const result = await new TaskGetUseCase(makeContainer()).run(
			makeJob({ id: 'task-1' })
		)

		expect(taskRepo.findById).toHaveBeenCalledWith('task-1', 'org-1')
		expect(result.data).toEqual(task)
	})

	it('does not return a task from another organization', async () => {
		taskRepo.findById.mockResolvedValue(null)

		await expect(
			new TaskGetUseCase(makeContainer()).run(makeJob({ id: 'other-task' }))
		).rejects.toBeInstanceOf(NotFoundError)

		expect(taskRepo.findById).toHaveBeenCalledWith('other-task', 'org-1')
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'task.get': true } }
			})
		} as unknown as TaskGetJobInterface

		const result = await TaskGetUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'task.get' })
	})
})
