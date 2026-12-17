import { ForbiddenError } from '@/errors'
import { JobInterface } from '@/types/job/JobInterface'
import { assertTenantScope } from './assertTenantScope'

const makeJob = (orgId: string | null): JobInterface =>
	({
		getUser: () => ({
			id: 'user-id',
			membership: orgId
				? {
						id: 'mem-id',
						organization: { id: orgId },
						role: {
							id: 'role-id',
							name: 'role',
							label: 'Role'
						},
						permissions: {}
					}
				: undefined
		})
	}) as unknown as JobInterface

describe('assertTenantScope', () => {
	it('passes when the user targets their own organization', () => {
		const job = makeJob('org-123')
		expect(() => assertTenantScope(job, 'org-123')).not.toThrow()
	})

	it('throws ForbiddenError when the user targets a different organization', () => {
		const job = makeJob('org-123')
		expect(() => assertTenantScope(job, 'org-456')).toThrow(ForbiddenError)
	})

	it('throws ForbiddenError when user has no active membership', () => {
		const job = makeJob(null)
		expect(() => assertTenantScope(job, 'org-123')).toThrow(ForbiddenError)
	})
})
