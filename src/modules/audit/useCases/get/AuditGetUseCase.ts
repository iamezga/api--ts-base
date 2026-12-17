import { ForbiddenError, NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import { Audit } from '../../entities'
import { AuditGetJobInterface } from './AuditGetJobInterface'

/**
 * @class AuditGetUseCase
 * @description Retrieves a single audit record by ID, scoped to the actor's organization.
 * TENANT users can only access audit records that belong to their own organization.
 * @permission audit.get
 */
export class AuditGetUseCase extends UseCase<AuditGetJobInterface> {
	static readonly permission: string = 'audit.get'

	constructor(container: DependencyContainer) {
		super(container)
	}

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	async run(
		job: AuditGetJobInterface
	): Promise<UseCaseResponseInterface<Audit>> {
		const { id } = job.getData()
		const { membership } = job.getUser()
		const organizationId = membership!.organization.id
		assertTenantScope(job, organizationId)

		const auditRepository = this.container.repositoryManager.get('audit')
		const audit = await auditRepository.findById(id)

		if (!audit) {
			throw new NotFoundError(`Audit record with ID '${id}' not found`)
		}

		// Users can only access audit records from their own organization
		if (audit.user.organizationId !== organizationId) {
			throw new ForbiddenError('Access to this audit record is forbidden')
		}

		return {
			data: audit,
			metadata: {
				retrievedAt: new Date().toISOString()
			}
		}
	}
}
