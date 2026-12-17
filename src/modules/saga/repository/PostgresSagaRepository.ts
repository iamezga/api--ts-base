import { Prisma } from '@/generated/prisma/client'
import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { TransactionContext } from '@/types/services/TransactionRunner'
import {
	SagaInstance,
	SagaInstanceInput,
	SagaJsonValue,
	SagaStatus,
	SagaStepPatch,
	SagaStepStatus
} from '../entities/Saga'
import { SagaRepositoryInterface } from '../entities/SagaRepositoryInterface'
import { Logger } from 'pino'

const isSagaStatus = (value: string): value is SagaStatus =>
	[
		'pending',
		'in-progress',
		'completed',
		'compensating',
		'compensated',
		'dead'
	].includes(value)

const isSagaStepStatus = (value: string): value is SagaStepStatus =>
	['pending', 'completed', 'failed', 'compensated', 'skipped'].includes(value)

const asSagaJsonValue = (
	value: Prisma.JsonValue | undefined
): SagaJsonValue => {
	if (value === undefined) return null
	if (
		value === null ||
		typeof value === 'string' ||
		typeof value === 'number' ||
		typeof value === 'boolean'
	) {
		return value
	}
	if (Array.isArray(value)) return value.map(asSagaJsonValue)
	return Object.fromEntries(
		Object.entries(value).map(([key, nested]) => [key, asSagaJsonValue(nested)])
	)
}

const mapInstance = (instance: {
	id: string
	type: string
	status: string
	context: Prisma.JsonValue
	createdAt: Date
	updatedAt: Date
	steps: Array<{
		id: string
		sagaId: string
		name: string
		status: string
		payload: Prisma.JsonValue
		attempts: number
		lastError: string | null
		compensation: Prisma.JsonValue
		createdAt: Date
		updatedAt: Date
	}>
}): SagaInstance => {
	if (!isSagaStatus(instance.status)) {
		throw new Error(`Invalid saga status: ${instance.status}`)
	}
	return {
		id: instance.id,
		type: instance.type,
		status: instance.status,
		context: asSagaJsonValue(instance.context),
		createdAt: instance.createdAt,
		updatedAt: instance.updatedAt,
		steps: instance.steps.map(step => {
			if (!isSagaStepStatus(step.status)) {
				throw new Error(`Invalid saga step status: ${step.status}`)
			}
			return {
				id: step.id,
				sagaId: step.sagaId,
				name: step.name,
				status: step.status,
				payload: step.payload === null ? null : asSagaJsonValue(step.payload),
				attempts: step.attempts,
				lastError: step.lastError,
				compensation:
					step.compensation === null
						? null
						: asSagaJsonValue(step.compensation),
				createdAt: step.createdAt,
				updatedAt: step.updatedAt
			}
		})
	}
}

export class PostgresSagaRepository implements SagaRepositoryInterface {
	private readonly logger: Logger

	constructor(
		private readonly db: DatabaseClientsMap['postgres'],
		container: DependencyContainer
	) {
		this.logger = container.logger
		this.logger.debug('Repository initialized: saga')
	}

	async create(
		instance: SagaInstanceInput,
		transaction?: TransactionContext
	): Promise<SagaInstance> {
		const db = (transaction as Prisma.TransactionClient | undefined) ?? this.db
		const created = await db.sagaInstance.create({
			data: {
				type: instance.type,
				status: instance.status ?? 'pending',
				context: instance.context as Prisma.InputJsonValue,
				steps: {
					create: instance.steps.map(step => ({
						name: step.name,
						status: step.status ?? 'pending',
						payload: step.payload as Prisma.InputJsonValue | undefined,
						compensation: step.compensation as Prisma.InputJsonValue | undefined
					}))
				}
			},
			include: { steps: true }
		})
		return mapInstance(created)
	}

	async findById(id: string): Promise<SagaInstance | null> {
		const instance = await this.db.sagaInstance.findUnique({
			where: { id },
			include: { steps: true }
		})
		return instance ? mapInstance(instance) : null
	}

	async findStale(options: {
		statuses: SagaStatus[]
		olderThanMs: number
		limit: number
	}): Promise<SagaInstance[]> {
		const instances = await this.db.sagaInstance.findMany({
			where: {
				status: { in: options.statuses },
				updatedAt: { lt: new Date(Date.now() - options.olderThanMs) }
			},
			include: { steps: true },
			orderBy: { updatedAt: 'asc' },
			take: options.limit
		})
		return instances.map(mapInstance)
	}

	async updateStepStatus(
		sagaId: string,
		stepName: string,
		patch: SagaStepPatch,
		transaction?: TransactionContext
	): Promise<void> {
		const db = (transaction as Prisma.TransactionClient | undefined) ?? this.db
		await db.sagaStep.update({
			where: { sagaId_name: { sagaId, name: stepName } },
			data: {
				status: patch.status,
				...(patch.payload !== undefined
					? { payload: patch.payload as Prisma.InputJsonValue }
					: {}),
				...(patch.lastError !== undefined
					? { lastError: patch.lastError }
					: {}),
				...(patch.attempts !== undefined ? { attempts: patch.attempts } : {}),
				...(patch.compensation !== undefined
					? {
							compensation: patch.compensation as Prisma.InputJsonValue
						}
					: {})
			}
		})
	}

	async updateInstanceStatus(
		sagaId: string,
		status: SagaStatus,
		transaction?: TransactionContext
	): Promise<void> {
		const db = (transaction as Prisma.TransactionClient | undefined) ?? this.db
		await db.sagaInstance.update({
			where: { id: sagaId },
			data: { status }
		})
	}
}
