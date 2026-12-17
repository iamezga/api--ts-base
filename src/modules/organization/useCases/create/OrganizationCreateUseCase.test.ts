import { vi } from 'vitest'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { Organization } from '../../entities/Organization'
import { OrganizationCreateJobInterface } from './OrganizationCreateJobInterface'
import { OrganizationCreateUseCase } from './OrganizationCreateUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'

describe('OrganizationCreateUseCase', () => {
	const organizationRepo = {
		findBySlug: vi.fn(),
		createWithOwnerBootstrap: vi.fn()
	}
	const auditService = { record: vi.fn() }

	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				organization: organizationRepo
			}),
			services: { auditService },
			logger
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown>,
		userOverrides?: Record<string, unknown>
	): OrganizationCreateJobInterface =>
		({
			getData: () => data,
			getMeta: () => ({}),
			logger,
			getAttempts: () => 1,
			getUser: () => ({
				id: 'user-123',
				email: 'user@example.com',
				name: 'Test User',
				surname: null,
				status: 'active',
				config: {},
				lastLogin: null,
				createdAt: new Date(),
				updatedAt: new Date(),
				deletedAt: null,
				memberships: [],
				membership: undefined,
				...userOverrides
			})
		}) as unknown as OrganizationCreateJobInterface

	const mockOrganization: Organization = {
		id: 'org-123',
		name: 'Acme Corporation',
		slug: 'acme-corporation-a1b2c3d4',
		email: 'info@acme.com',
		phone: '+1234567890',
		address: '123 Main St, City, State',
		timezone: 'America/New_York',
		config: {},
		createdAt: new Date('2024-01-01'),
		updatedAt: new Date('2024-01-01'),
		deletedAt: null
	}

	const bootstrapResult = (organization: Organization) => ({
		organization,
		membershipId: 'membership-123'
	})

	beforeEach(() => {
		vi.clearAllMocks()
		organizationRepo.findBySlug.mockResolvedValue(null)
		organizationRepo.createWithOwnerBootstrap.mockResolvedValue(
			bootstrapResult(mockOrganization)
		)
	})

	it('should not declare a permission', () => {
		expect(OrganizationCreateUseCase.permission).toBeUndefined()
		expect('getPermissionValidationData' in OrganizationCreateUseCase).toBe(
			false
		)
	})

	it('should create organization with a generated slug', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		const job = makeJob({
			name: 'Acme Corporation',
			email: 'info@acme.com',
			phone: '+1234567890',
			address: '123 Main St, City, State',
			timezone: 'America/New_York'
		})

		const result = await useCase.run(job)

		const generatedSlug = organizationRepo.findBySlug.mock.calls[0][0] as string
		expect(generatedSlug).toMatch(/^acme-corporation-[0-9a-f]{8}$/)
		expect(organizationRepo.createWithOwnerBootstrap).toHaveBeenCalledWith(
			expect.objectContaining({
				name: 'Acme Corporation',
				slug: generatedSlug,
				email: 'info@acme.com',
				phone: '+1234567890',
				address: '123 Main St, City, State',
				timezone: 'America/New_York'
			}),
			'user-123'
		)

		expect(result.data).toEqual(mockOrganization)
		expect(result.metadata?.message).toBe('Organization created successfully.')
		expect(result.metadata?.attempts).toBe(1)
	})

	it('should retry slug generation when a candidate is taken', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		organizationRepo.findBySlug
			.mockResolvedValueOnce(mockOrganization)
			.mockResolvedValue(null)

		const job = makeJob({ name: 'Acme Corporation' })
		await useCase.run(job)

		expect(organizationRepo.findBySlug).toHaveBeenCalledTimes(2)
		const firstSlug = organizationRepo.findBySlug.mock.calls[0][0]
		const secondSlug = organizationRepo.findBySlug.mock.calls[1][0]
		expect(secondSlug).not.toBe(firstSlug)
	})

	it('should throw when no unique slug can be generated', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		organizationRepo.findBySlug.mockResolvedValue(mockOrganization)

		const job = makeJob({ name: 'Acme Corporation' })
		await expect(useCase.run(job)).rejects.toMatchObject({
			statusCode: 400
		})
		expect(organizationRepo.createWithOwnerBootstrap).not.toHaveBeenCalled()
	})

	it('should reject inactive users', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		const job = makeJob({ name: 'Acme Corporation' }, { status: 'pending' })
		await expect(useCase.run(job)).rejects.toMatchObject({
			statusCode: 401
		})
		expect(organizationRepo.findBySlug).not.toHaveBeenCalled()
	})

	it('should set default timezone to UTC when not provided', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		const job = makeJob({ name: 'Test Organization' })
		await useCase.run(job)

		expect(organizationRepo.createWithOwnerBootstrap).toHaveBeenCalledWith(
			expect.objectContaining({ timezone: 'UTC' }),
			'user-123'
		)
	})

	it('should set null for optional email, phone, address when not provided', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		const job = makeJob({ name: 'Test Organization' })
		await useCase.run(job)

		expect(organizationRepo.createWithOwnerBootstrap).toHaveBeenCalledWith(
			expect.objectContaining({
				email: null,
				phone: null,
				address: null
			}),
			'user-123'
		)
	})

	it('should set default empty config when not provided', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		const job = makeJob({ name: 'Test Organization' })
		await useCase.run(job)

		expect(organizationRepo.createWithOwnerBootstrap).toHaveBeenCalledWith(
			expect.objectContaining({ config: {} }),
			'user-123'
		)
	})

	it('should preserve provided config object', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		const customConfig = { theme: 'dark', language: 'es' }

		const job = makeJob({
			name: 'Test Organization',
			config: customConfig
		})
		await useCase.run(job)

		expect(organizationRepo.createWithOwnerBootstrap).toHaveBeenCalledWith(
			expect.objectContaining({ config: customConfig }),
			'user-123'
		)
	})

	it('should return proper response structure', async () => {
		const container = makeContainer()
		const useCase = new OrganizationCreateUseCase(container)

		const job = makeJob({ name: 'Test Organization' })
		const result = await useCase.run(job)

		expect(result).toHaveProperty('data')
		expect(result).toHaveProperty('metadata')
		expect(result.metadata).toHaveProperty('attempts')
		expect(result.metadata).toHaveProperty('message')
		expect(result.data).toEqual(mockOrganization)
	})
})
