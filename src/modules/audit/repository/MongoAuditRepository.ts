import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	NormalizedPaginationInput,
	PaginatedResponse
} from '@/types/pagination'
import { buildPaginationMeta } from '@/utils/pagination'
import { Collection, Filter, OptionalUnlessRequiredId } from 'mongodb'
import { Logger } from 'pino'
import { Audit, AuditInput } from '../entities/Audit'
import { AuditFilters } from '../entities/AuditFilters'
import { AuditRepositoryInterface } from '../entities/AuditRepositoryInterface'

/**
 * @class MongoAuditRepository
 * @description Implements AuditRepositoryInterface for MongoDB.
 * Handles audit log persistence for the Mongo implementation.
 */
export class MongoAuditRepository implements AuditRepositoryInterface {
	private readonly collection: Collection<Audit>
	public readonly db: DatabaseClientsMap['mongo']

	private readonly logger: Logger

	constructor(db: DatabaseClientsMap['mongo'], container: DependencyContainer) {
		this.db = db
		this.collection = db.collection<Audit>('audits')
		this.logger = container.logger

		this.logger.debug('Repository initialized: audit (Mongo)')
	}

	/**
	 * @description Inserts a new audit record into the database.
	 * @param {AuditInput} data - The audit input object to be inserted.
	 * @returns {Promise<void>}
	 */
	public async insert(data: AuditInput): Promise<void> {
		try {
			const payload = {
				__auditMeta: {
					category: data.classification.category,
					severity: data.classification.severity,
					resultStatus: data.classification.result.status,
					resultErrorCode: data.classification.result.errorCode,
					resultMessage: data.classification.result.message,
					tags: data.classification.tags || []
				},
				data: data.payload || null
			}

			await this.collection.insertOne({
				...data,
				payload
			} as unknown as OptionalUnlessRequiredId<Audit>)
		} catch (error: unknown) {
			// It's crucial not to throw an error here. A failed audit log should not block the main user action.
			this.logger.error({ error }, 'Failed to insert audit record (Mongo).')
		}
	}

	async findById(id: string): Promise<Audit | null> {
		try {
			const record = await this.collection.findOne({ _id: id })
			return record || null
		} catch (error: unknown) {
			this.logger?.error(
				{ error, id },
				'Failed to find audit record by ID (Mongo).'
			)
			return null
		}
	}

	/** Queries audit events with the given filters and pagination. */
	async find(
		filters: AuditFilters,
		pagination: NormalizedPaginationInput
	): Promise<PaginatedResponse<Audit>> {
		try {
			const query: Filter<Audit> = {}

			if (filters.id) query._id = filters.id
			if (filters.action) {
				query.action = filters.action as AuditInput['action']
			}
			if (filters.jobId) query.jobId = filters.jobId
			if (filters.ip) query.ip = filters.ip
			if (filters.category)
				query['payload.__auditMeta.category'] = filters.category
			if (filters.severity)
				query['payload.__auditMeta.severity'] = filters.severity
			if (filters.resultStatus) {
				query['payload.__auditMeta.resultStatus'] = filters.resultStatus
			}

			if (filters.userId) query['user.userId'] = filters.userId
			if (filters.userEmail) query['user.userEmail'] = filters.userEmail
			if (filters.sessionId) query['user.sessionId'] = filters.sessionId
			if (filters.membershipId) {
				query['user.membershipId'] = filters.membershipId
			}
			if (filters.organizationId) {
				query['user.organizationId'] = filters.organizationId
			}
			if (filters.roleId) query['user.roleId'] = filters.roleId
			if (filters.actorType) query['user.actorType'] = filters.actorType

			if (filters.resourceType) {
				query['resource.resourceType'] = filters.resourceType
			}
			if (filters.resourceId) query['resource.resourceId'] = filters.resourceId

			if (filters.startDate || filters.endDate) {
				const range: { $gte?: Date; $lte?: Date } = {}
				if (filters.startDate) {
					range.$gte = filters.startDate
				}
				if (filters.endDate) {
					range.$lte = filters.endDate
				}
				query.timestamp = range as Filter<Audit>['timestamp']
			}

			const totalItems = await this.collection.countDocuments(query)

			const records = await this.collection
				.find(query)
				.skip(pagination.skip)
				.limit(pagination.limit)
				.sort({ [pagination.sortBy]: pagination.sortOrder === 'asc' ? 1 : -1 })
				.toArray()

			return {
				items: records,
				pagination: buildPaginationMeta(
					totalItems,
					pagination.page,
					pagination.limit
				)
			}
		} catch (error: unknown) {
			this.logger?.error(
				{ error, filters, pagination },
				'Failed to find audit records (Mongo).'
			)
			return {
				items: [],
				pagination: buildPaginationMeta(0, pagination.page, pagination.limit)
			}
		}
	}
}
