import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import {
	Task,
	TaskCreateInput,
	TaskStatus,
	TaskUpdateInput
} from '../entities/Task'
import { TaskFilters } from '../entities/TaskFilters'
import { TaskRepositoryInterface } from '../entities/TaskRepositoryInterface'

const mapTask = (task: {
	id: string
	organizationId: string
	title: string
	description: string | null
	status: TaskStatus
	dueDate: Date | null
	createdAt: Date
	updatedAt: Date
	deletedAt: Date | null
}): Task => task

export class TaskRepository implements TaskRepositoryInterface {
	private readonly logger: Logger

	constructor(
		private readonly db: DatabaseClientsMap['postgres'],
		container: DependencyContainer
	) {
		this.logger = container.logger
		this.logger.debug('Repository initialized: task')
	}

	async findById(id: string, organizationId?: string): Promise<Task | null> {
		const where: Prisma.TaskWhereInput = { id, deletedAt: null }
		if (organizationId) where.organizationId = organizationId

		const task = await this.db.task.findFirst({ where })
		return task ? mapTask(task) : null
	}

	async create(data: TaskCreateInput): Promise<Task> {
		const task = await this.db.task.create({ data })
		return mapTask(task)
	}

	async update(
		id: string,
		data: TaskUpdateInput,
		organizationId?: string
	): Promise<Task> {
		const task = await this.db.task.update({
			where: organizationId ? { id, organizationId } : { id },
			data
		})
		return mapTask(task)
	}

	async delete(id: string, organizationId?: string): Promise<boolean> {
		const result = await this.db.task.updateMany({
			where: {
				id,
				...(organizationId ? { organizationId } : {}),
				deletedAt: null
			},
			data: { deletedAt: new Date() }
		})
		return result.count === 1
	}

	async findAll(organizationId?: string): Promise<Task[]> {
		const tasks = await this.db.task.findMany({
			where: {
				deletedAt: null,
				...(organizationId ? { organizationId } : {})
			}
		})
		return tasks.map(mapTask)
	}

	async findMany(
		filters: TaskFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Task>> {
		const where: Prisma.TaskWhereInput = { deletedAt: null }
		if (filters.organizationId) where.organizationId = filters.organizationId
		if (filters.title)
			where.title = { contains: filters.title, mode: 'insensitive' }
		if (filters.status) where.status = filters.status

		const [totalItems, tasks] = await Promise.all([
			this.db.task.count({ where }),
			this.db.task.findMany({
				where,
				skip: pagination.skip,
				take: pagination.limit,
				orderBy: { [pagination.sortBy]: pagination.sortOrder }
			})
		])

		return {
			items: tasks.map(mapTask),
			pagination: buildPaginationMeta(
				totalItems,
				pagination.page,
				pagination.limit
			)
		}
	}
}
