import { BadRequestError, NotFoundError } from '@/errors'
import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import { Module } from '../entities/Module'
import { ModuleFilters } from '../entities/ModuleFilters'
import { ModuleRepositoryInterface } from '../entities/ModuleRepositoryInterface'

export class ModuleRepository implements ModuleRepositoryInterface {
	private readonly logger: Logger

	constructor(
		private readonly db: DatabaseClientsMap['postgres'],
		container: DependencyContainer
	) {
		this.logger = container.logger
		this.logger.debug('Repository initialized: module')
	}

	private map(record: {
		id: string
		key: string
		label: string
		active: boolean
		createdAt: Date
		updatedAt: Date
		deletedAt: Date | null
	}): Module {
		return { ...record }
	}

	async findById(id: string): Promise<Module | null> {
		const record = await this.db.module.findFirst({
			where: { id, deletedAt: null }
		})
		return record ? this.map(record) : null
	}

	async findByKey(key: string): Promise<Module | null> {
		const record = await this.db.module.findFirst({
			where: { key, deletedAt: null }
		})
		return record ? this.map(record) : null
	}

	async create(data: {
		key: string
		label: string
		active?: boolean
	}): Promise<Module> {
		try {
			const record = await this.db.module.create({ data })
			return this.map(record)
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === 'P2002'
			) {
				throw new BadRequestError('Module key already in use')
			}
			throw error
		}
	}

	async update(
		id: string,
		data: {
			key?: string
			label?: string
			active?: boolean
			deletedAt?: Date | null
		}
	): Promise<Module> {
		try {
			const record = await this.db.module.update({
				where: { id, deletedAt: null },
				data
			})
			return this.map(record)
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === 'P2025'
			) {
				throw new NotFoundError(`Module with ID '${id}' not found`)
			}
			throw error
		}
	}

	async delete(id: string): Promise<boolean> {
		try {
			await this.db.module.update({
				where: { id, deletedAt: null },
				data: { deletedAt: new Date() },
				select: { id: true }
			})
			return true
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === 'P2025'
			) {
				throw new NotFoundError(`Module with ID '${id}' not found`)
			}
			throw error
		}
	}

	async findAll(): Promise<Module[]> {
		const records = await this.db.module.findMany({
			where: { active: true, deletedAt: null }
		})
		return records.map(record => this.map(record))
	}

	async findMany(
		filters: ModuleFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Module>> {
		const where: Prisma.ModuleWhereInput = { deletedAt: null }
		if (filters.active !== undefined) where.active = filters.active
		if (filters.key) where.key = { contains: filters.key, mode: 'insensitive' }

		const totalItems = await this.db.module.count({ where })
		const records = await this.db.module.findMany({
			where,
			skip: pagination.skip,
			take: pagination.limit,
			orderBy: { [pagination.sortBy]: pagination.sortOrder }
		})

		return {
			items: records.map(record => this.map(record)),
			pagination: buildPaginationMeta(
				totalItems,
				pagination.page,
				pagination.limit
			)
		}
	}
}
