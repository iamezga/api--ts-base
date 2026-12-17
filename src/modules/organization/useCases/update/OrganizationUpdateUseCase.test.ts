import { BadRequestError, NotFoundError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { OrganizationUpdateJobInterface } from './OrganizationUpdateJobInterface'
import { OrganizationUpdateUseCase } from './OrganizationUpdateUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('OrganizationUpdateUseCase', () => {
	const orgRepo = { findById: vi.fn(), findBySlug: vi.fn(), update: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({ organization: orgRepo })
		}) as unknown as DependencyContainer

	const makeJob = (data: Record<string, unknown>) =>
		({
			getData: () => data,
			getAttempts: () => 1,
			getUser: () => ({
				id: 'user-1',
				membership: {
					id: 'membership-1',
					organization: {
						id: 'org-1',
						name: 'Org',
						timezone: 'UTC'
					},
					role: {
						id: 'role-1',
						name: 'admin',
						label: 'Admin'
					},
					permissions: { 'organization.update': {} }
				}
			}),
			logger
		}) as unknown as OrganizationUpdateJobInterface

	const mockOrg = {
		id: 'org-1',
		name: 'Test Org',
		slug: 'test-org',
		email: null,
		phone: null,
		address: null,
		timezone: 'UTC',
		config: {},
		createdAt: new Date('2026-01-01'),
		updatedAt: new Date('2026-01-01'),
		deletedAt: null
	}

	beforeEach(() => {
		resetTestSingletons()
		vi.clearAllMocks()
	})

	afterEach(() => {
		resetTestSingletons()
	})

	it('has the organization.update permission', () => {
		expect(OrganizationUpdateUseCase.permission).toBe('organization.update')
	})

	it('updates the organization successfully', async () => {
		const updated = { ...mockOrg, name: 'New Name' }
		orgRepo.findById.mockResolvedValue(mockOrg)
		orgRepo.update.mockResolvedValue(updated)

		const result = await new OrganizationUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'org-1', name: 'New Name' })
		)

		expect(orgRepo.findById).toHaveBeenCalledWith('org-1')
		expect(orgRepo.update).toHaveBeenCalledWith('org-1', { name: 'New Name' })
		expect(result.data).toEqual(updated)
	})

	it('does not forward non-editable fields', async () => {
		orgRepo.findById.mockResolvedValue(mockOrg)
		orgRepo.update.mockResolvedValue({ ...mockOrg, name: 'New Name' })

		await new OrganizationUpdateUseCase(makeContainer()).run(
			makeJob({
				id: 'org-1',
				name: 'New Name',
				createdAt: new Date('1999-01-01'),
				deletedAt: null
			})
		)

		expect(orgRepo.update).toHaveBeenCalledWith('org-1', {
			name: 'New Name'
		})
	})

	it('throws NotFoundError when the organization does not exist', async () => {
		orgRepo.findById.mockResolvedValue(null)

		await expect(
			new OrganizationUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'org-1' })
			)
		).rejects.toThrow(NotFoundError)
	})

	it('throws BadRequestError when slug is already in use', async () => {
		orgRepo.findById.mockResolvedValue(mockOrg)
		orgRepo.findBySlug.mockResolvedValue({
			...mockOrg,
			id: 'other-org',
			slug: 'taken'
		})

		await expect(
			new OrganizationUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'org-1', slug: 'taken' })
			)
		).rejects.toThrow(BadRequestError)
	})

	it('updates the slug when the new one is not taken', async () => {
		const updated = { ...mockOrg, slug: 'new-slug' }
		orgRepo.findById.mockResolvedValue(mockOrg)
		orgRepo.findBySlug.mockResolvedValue(null)
		orgRepo.update.mockResolvedValue(updated)

		const result = await new OrganizationUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'org-1', slug: 'new-slug' })
		)

		expect(orgRepo.findBySlug).toHaveBeenCalledWith('new-slug')
		expect(orgRepo.update).toHaveBeenCalledWith('org-1', {
			slug: 'new-slug'
		})
		expect(result.data).toEqual(updated)
	})

	it('throws ForbiddenError when a TENANT user updates another org', async () => {
		const crossOrgJob = {
			getData: () => ({ id: 'other-org', name: 'Hack' }),
			getAttempts: () => 1,
			getUser: () => ({
				id: 'user-1',
				membership: {
					id: 'membership-1',
					organization: {
						id: 'org-1',
						name: 'Org',
						timezone: 'UTC'
					},
					role: {
						id: 'role-1',
						name: 'admin',
						label: 'Admin'
					},
					permissions: {}
				}
			}),
			logger
		} as unknown as OrganizationUpdateJobInterface

		await expect(
			new OrganizationUpdateUseCase(makeContainer()).run(crossOrgJob)
		).rejects.toMatchObject({ statusCode: 403 })
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'organization.update': true } }
			})
		} as unknown as OrganizationUpdateJobInterface

		const result = await OrganizationUpdateUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'organization.update' })
	})
})
