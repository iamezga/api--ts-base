import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'
import { vi } from 'vitest'
import { Task } from '../../entities/Task'
import { TaskCreateJobInterface } from './TaskCreateJobInterface'
import { TaskCreateUseCase } from './TaskCreateUseCase'

describe('TaskCreateUseCase', () => {
	const taskRepo = { create: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		createContainerMock({
			logger,
			repositoryManager: createRepositoryManagerMock({ task: taskRepo })
		})

	const makeJob = (
		data: ReturnType<TaskCreateJobInterface['getData']>
	): TaskCreateJobInterface =>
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
					permissions: { 'task.create': {} }
				}
			}),
			logger
		}) as unknown as TaskCreateJobInterface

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

	it('has the task.create permission', () => {
		expect(TaskCreateUseCase.permission).toBe('task.create')
	})

	it('creates a task in the active organization', async () => {
		taskRepo.create.mockResolvedValue(task)
		const dueDate = new Date('2026-12-10')

		const result = await new TaskCreateUseCase(makeContainer()).run(
			makeJob({
				title: 'Prepare release',
				description: 'Ship the next version',
				dueDate
			})
		)

		expect(taskRepo.create).toHaveBeenCalledWith({
			organizationId: 'org-1',
			title: 'Prepare release',
			description: 'Ship the next version',
			dueDate
		})
		expect(result.data).toEqual(task)
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'task.create': true } }
			})
		} as unknown as TaskCreateJobInterface

		const result = await TaskCreateUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'task.create' })
	})
})
