import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'
import { vi } from 'vitest'
import { Task } from '../../entities/Task'
import { TaskListJobInterface } from './TaskListJobInterface'
import { TaskListUseCase } from './TaskListUseCase'

describe('TaskListUseCase', () => {
	const taskRepo = { findMany: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		createContainerMock({
			logger,
			repositoryManager: createRepositoryManagerMock({ task: taskRepo })
		})

	const makeJob = (
		data: ReturnType<TaskListJobInterface['getData']>
	): TaskListJobInterface =>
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
					permissions: { 'task.list': {} }
				}
			}),
			logger
		}) as unknown as TaskListJobInterface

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

	const paginated = {
		items: [task],
		pagination: {
			currentPage: 1,
			totalPages: 1,
			totalItems: 1,
			itemsPerPage: 20,
			hasNextPage: false,
			hasPreviousPage: false
		}
	}

	beforeEach(() => {
		resetTestSingletons()
		vi.clearAllMocks()
	})

	afterEach(() => {
		resetTestSingletons()
	})

	it('has the task.list permission', () => {
		expect(TaskListUseCase.permission).toBe('task.list')
	})

	it('lists only tasks from the active organization with pagination', async () => {
		taskRepo.findMany.mockResolvedValue(paginated)

		const result = await new TaskListUseCase(makeContainer()).run(
			makeJob({ status: 'PENDING', title: 'release' })
		)

		expect(taskRepo.findMany).toHaveBeenCalledWith(
			{
				organizationId: 'org-1',
				status: 'PENDING',
				title: 'release'
			},
			expect.objectContaining({ page: 1, limit: 20, sortBy: 'createdAt' })
		)
		expect(result.data).toEqual(paginated)
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'task.list': true } }
			})
		} as unknown as TaskListJobInterface

		const result = await TaskListUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'task.list' })
	})
})
