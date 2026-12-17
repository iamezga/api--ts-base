import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { AuthMeJobInterface } from './AuthMeJobInterface'
import { AuthMeUseCase } from './AuthMeUseCase'
import { createLoggerMock } from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('AuthMeUseCase', () => {
	const logger = createLoggerMock()

	const makeUser = () =>
		({
			id: 'user-1',
			email: 'user@example.com',
			name: 'Test',
			surname: 'User',
			status: 'active',
			config: {},
			lastLogin: null,
			createdAt: new Date('2026-01-01'),
			updatedAt: new Date('2026-01-01'),
			deletedAt: null,
			memberships: [],
			membership: {
				id: 'membership-1',
				organization: {
					id: 'org-1',
					name: 'Org',
					timezone: 'UTC'
				},
				role: {
					id: 'role-1',
					name: 'member',
					label: 'Member'
				},
				permissions: {}
			}
		}) as const

	const makeJob = (): AuthMeJobInterface =>
		({
			getData: () => ({}),
			getUser: () => makeUser(),
			getAttempts: () => 1,
			logger
		}) as unknown as AuthMeJobInterface

	beforeEach(() => {
		resetTestSingletons()
		vi.clearAllMocks()
	})

	afterEach(() => {
		resetTestSingletons()
	})

	it('returns the authenticated user and active membership', async () => {
		const useCase = new AuthMeUseCase({} as DependencyContainer)
		const result = await useCase.run(makeJob())

		expect(result.data).toEqual(makeUser())
		expect(result.data.membership?.organization.id).toBe('org-1')
	})
})
