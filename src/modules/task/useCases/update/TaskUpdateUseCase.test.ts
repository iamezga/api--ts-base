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
import { TaskUpdateJobInterface } from './TaskUpdateJobInterface'
import { TaskUpdateUseCase } from './TaskUpdateUseCase'

describe('TaskUpdateUseCase', () => {
	const taskRepo = {
		findById: vi.fn(),
		update: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		createContainerMock({
			logger,
			repositoryManager: createRepositoryManagerMock({ task: taskRepo })
		})

	const makeJob = (
		data: ReturnType<TaskUpdateJobInterface['getData']>
	): TaskUpdateJobInterface =>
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
					permissions: { 'task.update': {} }
				}
			}),
			logger
		}) as unknown as TaskUpdateJobInterface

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

	it('has the task.update permission', () => {
		expect(TaskUpdateUseCase.permission).toBe('task.update')
	})

	it('updates a task scoped to the active organization', async () => {
		taskRepo.findById.mockResolvedValue(task)
		taskRepo.update.mockResolvedValue({ ...task, status: 'COMPLETED' })

		const result = await new TaskUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'task-1', status: 'COMPLETED' })
		)

		expect(taskRepo.findById).toHaveBeenCalledWith('task-1', 'org-1')
		expect(taskRepo.update).toHaveBeenCalledWith(
			'task-1',
			{ status: 'COMPLETED' },
			'org-1'
		)
		expect(result.data.status).toBe('COMPLETED')
	})

	it('does not update a task that does not exist', async () => {
		taskRepo.findById.mockResolvedValue(null)

		await expect(
			new TaskUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'missing', title: 'Nope' })
			)
		).rejects.toBeInstanceOf(NotFoundError)

		expect(taskRepo.update).not.toHaveBeenCalled()
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'task.update': true } }
			})
		} as unknown as TaskUpdateJobInterface

		const result = await TaskUpdateUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'task.update' })
	})
})
