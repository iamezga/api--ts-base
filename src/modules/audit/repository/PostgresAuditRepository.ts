import { Prisma, PrismaClient } from '@/generated/prisma/client'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { buildPaginationMeta } from '@/utils/pagination'
import { Logger } from 'pino'
import { Audit, AuditInput } from '../entities/Audit'
import {
	AuditCategory,
	AuditResultStatus,
	AuditSeverity
} from '../entities/AuditCatalog'
import { AuditFilters } from '../entities/AuditFilters'
import { AuditRepositoryInterface } from '../entities/AuditRepositoryInterface'

/**
 * @class PostgresAuditRepository
 * @description Implements AuditRepositoryInterface for PostgreSQL using PrismaClient.
 * Handles audit log persistence for the Postgres implementation.
 */
export class PostgresAuditRepository implements AuditRepositoryInterface {
	private prisma: PrismaClient

	private readonly logger: Logger

	private isRecord(value: unknown): value is Record<string, unknown> {
		return !!value && typeof value === 'object'
	}

	private normalizeCategory(value: unknown): AuditCategory {
		return typeof value === 'string'
			? (value as AuditCategory)
			: ('operational' as AuditCategory)
	}

	private normalizeSeverity(value: unknown): AuditSeverity {
		return typeof value === 'string'
			? (value as AuditSeverity)
			: ('info' as AuditSeverity)
	}

	private normalizeResultStatus(value: unknown): AuditResultStatus {
		return typeof value === 'string'
			? (value as AuditResultStatus)
			: ('success' as AuditResultStatus)
	}

	private extractClassificationAndPayload(rawPayload: unknown) {
		const defaultClassification = {
			category: 'operational' as const,
			severity: 'info' as const,
			result: { status: 'success' as const },
			tags: [] as string[]
		}

		if (!this.isRecord(rawPayload)) {
			return {
				classification: defaultClassification,
				payload: rawPayload
			}
		}

		const meta = rawPayload.__auditMeta
		if (!this.isRecord(meta)) {
			return {
				classification: defaultClassification,
				payload: rawPayload
			}
		}

		return {
			classification: {
				category: this.normalizeCategory(meta.category),
				severity: this.normalizeSeverity(meta.severity),
				result: {
					status: this.normalizeResultStatus(meta.resultStatus),
					errorCode:
						typeof meta.resultErrorCode === 'string'
							? meta.resultErrorCode
							: undefined,
					message:
						typeof meta.resultMessage === 'string'
							? meta.resultMessage
							: undefined
				},
				tags: Array.isArray(meta.tags)
					? meta.tags.filter((tag): tag is string => typeof tag === 'string')
					: []
			},
			payload: rawPayload.data
		}
	}

	constructor(prisma: PrismaClient, container: DependencyContainer) {
		this.prisma = prisma
		this.logger = container.logger

		this.logger.debug('Repository initialized: audit (Postgres)')
	}

	async insert(auditLog: AuditInput): Promise<void> {
		try {
			const persistedPayload = {
				__auditMeta: {
					category: auditLog.classification.category,
					severity: auditLog.classification.severity,
					resultStatus: auditLog.classification.result.status,
					resultErrorCode: auditLog.classification.result.errorCode,
					resultMessage: auditLog.classification.result.message,
					tags: auditLog.classification.tags || []
				},
				data: auditLog.payload || null
			}

			await this.prisma.audit.create({
				data: {
					action: auditLog.action,
					jobId: auditLog.jobId,
					timestamp: auditLog.timestamp,
					user: auditLog.user as unknown as Prisma.InputJsonValue,
					resource: auditLog.resource as unknown as Prisma.InputJsonValue,
					payload: persistedPayload as unknown as Prisma.InputJsonValue,
					ip: auditLog.ip
				}
			})
		} catch (error: unknown) {
			// Do not throw from audit failures - should not block main flow
			this.logger?.error({ error }, 'Failed to insert audit record (Postgres).')
		}
	}

	async findById(id: string): Promise<Audit | null> {
		try {
			const record = await this.prisma.audit.findUnique({
				where: { id }
			})

			if (!record) return null
			const { classification, payload } = this.extractClassificationAndPayload(
				record.payload
			)

			return {
				_id: record.id,
				action: record.action as AuditInput['action'],
				jobId: record.jobId,
				timestamp: record.timestamp,
				classification,
				user: record.user as unknown as AuditInput['user'],
				resource: record.resource as unknown as AuditInput['resource'],
				payload: payload as Record<string, unknown> | undefined,
				ip: record.ip || undefined
			}
		} catch (error: unknown) {
			this.logger?.error(
				{ error, id },
				'Failed to find audit record by ID (Postgres).'
			)
			return null
		}
	}

	async find(
		filters: AuditFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Audit>> {
		try {
			const where: Prisma.AuditWhereInput = {}
			const andClauses: Prisma.AuditWhereInput[] = []

			if (filters.id) where.id = filters.id
			if (filters.action) where.action = filters.action
			if (filters.jobId) where.jobId = filters.jobId
			if (filters.ip) where.ip = filters.ip
			if (filters.category) {
				andClauses.push({
					payload: {
						path: ['__auditMeta', 'category'],
						equals: filters.category
					}
				})
			}
			if (filters.severity) {
				andClauses.push({
					payload: {
						path: ['__auditMeta', 'severity'],
						equals: filters.severity
					}
				})
			}
			if (filters.resultStatus) {
				andClauses.push({
					payload: {
						path: ['__auditMeta', 'resultStatus'],
						equals: filters.resultStatus
					}
				})
			}

			// JSON path filtering for nested user fields
			if (filters.userId) {
				andClauses.push({
					user: { path: ['userId'], equals: filters.userId }
				})
			}
			if (filters.userEmail) {
				andClauses.push({
					user: { path: ['userEmail'], equals: filters.userEmail }
				})
			}
			if (filters.sessionId) {
				andClauses.push({
					user: { path: ['sessionId'], equals: filters.sessionId }
				})
			}
			if (filters.membershipId) {
				andClauses.push({
					user: { path: ['membershipId'], equals: filters.membershipId }
				})
			}
			if (filters.organizationId) {
				andClauses.push({
					user: { path: ['organizationId'], equals: filters.organizationId }
				})
			}
			if (filters.roleId) {
				andClauses.push({
					user: { path: ['roleId'], equals: filters.roleId }
				})
			}
			if (filters.actorType) {
				andClauses.push({
					user: { path: ['actorType'], equals: filters.actorType }
				})
			}

			// JSON path filtering for nested resource fields
			if (filters.resourceType) {
				andClauses.push({
					resource: { path: ['resourceType'], equals: filters.resourceType }
				})
			}
			if (filters.resourceId) {
				andClauses.push({
					resource: { path: ['resourceId'], equals: filters.resourceId }
				})
			}

			// Date range filtering
			if (filters.startDate || filters.endDate) {
				where.timestamp = {}
				if (filters.startDate) {
					where.timestamp.gte = filters.startDate
				}
				if (filters.endDate) {
					where.timestamp.lte = filters.endDate
				}
			}

			if (andClauses.length > 0) {
				where.AND = andClauses
			}

			const totalItems = await this.prisma.audit.count({ where })

			const records = await this.prisma.audit.findMany({
				where,
				skip: pagination.skip,
				take: pagination.limit,
				orderBy: {
					[pagination.sortBy]: pagination.sortOrder
				}
			})

			const items: Audit[] = records.map(record => {
				const { classification, payload } =
					this.extractClassificationAndPayload(record.payload)

				return {
					_id: record.id,
					action: record.action as AuditInput['action'],
					jobId: record.jobId,
					timestamp: record.timestamp,
					classification,
					user: record.user as unknown as AuditInput['user'],
					resource: record.resource as unknown as AuditInput['resource'],
					payload: payload as Record<string, unknown> | undefined,
					ip: record.ip || undefined
				}
			})

			return {
				items,
				pagination: buildPaginationMeta(
					totalItems,
					pagination.page,
					pagination.limit
				)
			}
		} catch (error: unknown) {
			this.logger?.error(
				{ error, filters, pagination },
				'Failed to find audit records (Postgres).'
			)
			return {
				items: [],
				pagination: buildPaginationMeta(0, pagination.page, pagination.limit)
			}
		}
	}
}
