import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { PaginatedResponse } from '@/types/pagination'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { normalizePagination } from '@/utils/pagination'
import { Audit, AuditFilters } from '../../entities'
import { AuditListJobInterface } from './AuditListJobInterface'

/**
 * @class AuditListUseCase
 * @description Searches and retrieves audit logs with advanced filtering and pagination.
 *
 * Use Case Flow:
 * 1. Extract filter criteria from request data
 * 2. Validate user has 'audit.list' permission
 * 3. Normalize pagination parameters (page, limit, sortBy, sortOrder)
 * 4. Query audit repository with filters and pagination
 * 5. Return audit records with pagination metadata
 *
 * Supported Filters:
 * - id: Audit record ID
 * - action: Action type (create, update, delete, login, etc.)
 * - jobId: Associated job identifier
 * - userId: User who performed the action
 * - userEmail: Email of user who performed the action
 * - organizationId: Organization context
 * - resourceType: Type of resource affected (User, Role, etc.)
 * - resourceId: ID of affected resource
 * - ip: IP address of request
 * - startDate/endDate: Date range filter
 *
 * @permission audit.find
 */
export class AuditListUseCase extends UseCase<AuditListJobInterface> {
	static readonly permission: string = 'audit.list'

	constructor(container: DependencyContainer) {
		super(container)
	}

	/**
	 * Generates the permission validation data for this use case. It uses the static `buildPermissionSchema`
	 * method from the base `UseCase` class to create a schema based on the defined permission and the job context.
	 * @param {JobInterface} job - The job object containing the user context and request metadata.
	 * @param {DependencyContainer} container - The application's dependency container.
	 * @returns {Promise<UseCasePermissionValidationData>} A promise that resolves to the schema and data for validation.
	 */
	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	/**
	 * Executes the use case to find audit records based on provided filters and pagination options.
	 * It interacts with the audit repository to retrieve the data and returns it along with metadata about the query.
	 * @param {AuditListJobInterface} job - The Job object containing filter criteria and pagination options.
	 * @returns {Promise<UseCaseResponseInterface<Audit[]>>} A promise that resolves to an array of audit records with metadata.
	 */
	async run(
		job: AuditListJobInterface
	): Promise<UseCaseResponseInterface<PaginatedResponse<Audit>>> {
		const data = job.getData()
		const { membership } = job.getUser()
		const membershipOrgId = membership!.organization.id
		assertTenantScope(job, membershipOrgId)

		// Users are always restricted to their own organization's audit logs.
		const organizationId = membershipOrgId

		const filters: AuditFilters = {
			category: data.category,
			severity: data.severity,
			resultStatus: data.resultStatus,
			id: data.id,
			action: data.action,
			jobId: data.jobId,
			userId: data.userId,
			userEmail: data.userEmail,
			actorType: data.actorType,
			sessionId: data.sessionId,
			membershipId: data.membershipId,
			organizationId,
			roleId: data.roleId,
			resourceType: data.resourceType,
			resourceId: data.resourceId,
			ip: data.ip,
			startDate: data.startDate ? new Date(data.startDate) : undefined,
			endDate: data.endDate ? new Date(data.endDate) : undefined
		}

		const pagination = normalizePagination(
			{
				page: data.page,
				limit: data.limit,
				sortBy: data.sortBy,
				sortOrder: data.sortOrder
			},
			'createdAt'
		)

		const auditRepository = this.container.repositoryManager.get('audit')
		const result = await auditRepository.find(filters, pagination)

		return {
			data: {
				items: result.items,
				pagination: result.pagination
			},
			metadata: {
				queriedAt: new Date().toISOString(),
				appliedFilters: Object.keys(filters).filter(
					key => filters[key as keyof AuditFilters] !== undefined
				)
			}
		}
	}
}
