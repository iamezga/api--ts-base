import { BadRequestError, NotFoundError } from '@/errors'
import { assertTenantScope } from '@/lib/assertTenantScope'
import { UseCase } from '@/lib/UseCase'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'
import { UseCasePermissionValidationData } from '@/types/useCase/UseCasePermissionValidationData'
import { UseCaseResponseInterface } from '@/types/useCase/UseCaseResponseInterface'
import {
	Organization,
	OrganizationUpdateInput
} from '../../entities/Organization'
import { OrganizationUpdateJobInterface } from './OrganizationUpdateJobInterface'

/**
 * @class OrganizationUpdateUseCase
 * @description Updates an existing organization's data, scoped to the actor's organization.
 * @permission organization.update
 */
export class OrganizationUpdateUseCase extends UseCase<OrganizationUpdateJobInterface> {
	static readonly permission: string = 'organization.update'

	constructor(container: DependencyContainer) {
		super(container)
	}

	static async getPermissionValidationData(
		job: JobInterface,
		_container: DependencyContainer
	): Promise<UseCasePermissionValidationData> {
		return this.buildPermissionSchema(this.permission, job)
	}

	public async run(
		job: OrganizationUpdateJobInterface
	): Promise<UseCaseResponseInterface<Organization>> {
		const { id, name, slug, email, phone, address, timezone, config } =
			job.getData()
		assertTenantScope(job, id)

		const orgRepo = this.container.repositoryManager.get('organization')

		const existing = await orgRepo.findById(id)
		if (!existing) {
			throw new NotFoundError(`Organization with ID '${id}' not found`)
		}

		if (slug && slug !== existing.slug) {
			const taken = await orgRepo.findBySlug(slug)
			if (taken) {
				throw new BadRequestError('Organization slug already in use')
			}
		}

		const updateFields: OrganizationUpdateInput = Object.fromEntries(
			Object.entries({
				name,
				slug,
				email,
				phone,
				address,
				timezone,
				config
			}).filter(([, value]) => value !== undefined)
		)

		const updated = await orgRepo.update(id, updateFields)

		return {
			data: updated,
			metadata: {
				attempts: job.getAttempts(),
				message: 'Organization updated successfully.'
			}
		}
	}
}
