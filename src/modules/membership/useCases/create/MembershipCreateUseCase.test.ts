import { vi } from 'vitest'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { Membership } from '../../entities/Membership'
import { MembershipCreateJobInterface } from './MembershipCreateJobInterface'
import { MembershipCreateUseCase } from './MembershipCreateUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'

describe('MembershipCreateUseCase', () => {
	const userRepo = {
		findById: vi.fn()
	}

	const organizationRepo = {
		findById: vi.fn()
	}

	const roleRepo = {
		findById: vi.fn()
	}

	const membershipRepo = {
		findByUserAndOrganization: vi.fn(),
		create: vi.fn()
	}

	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepo,
				organization: organizationRepo,
				role: roleRepo,
				membership: membershipRepo
			}),
			logger
		}) as unknown as DependencyContainer

	const makeJob = (
		data: Record<string, unknown>,
		orgId = 'org-123'
	): MembershipCreateJobInterface =>
		({
			getData: () => data,
			logger,
			getAttempts: () => 1,
			getUser: () => ({
				id: 'user-123',
				email: 'user@example.com',
				name: 'Test User',
				membership: {
					id: 'membership-abc',
					organization: {
						id: orgId,
						name: 'Acme',
						timezone: 'UTC'
					},
					role: {
						id: 'role-abc',
						name: 'owner',
						label: 'Owner'
					},
					permissions: {
						'membership.create': true,
						'membership.read': true
					}
				}
			})
		}) as unknown as MembershipCreateJobInterface

	const mockUser = {
		id: 'user-123',
		email: 'user@example.com',
		name: 'John Doe',
		status: 'active',
		createdAt: new Date('2024-01-01'),
		updatedAt: new Date('2024-01-01'),
		deletedAt: null
	}

	const mockOrganization = {
		id: 'org-123',
		name: 'Acme Corporation',
		timezone: 'UTC'
	}

	const mockRole = {
		id: 'role-123',
		organizationId: 'org-123',
		name: 'admin',
		label: 'Administrator',
		description: 'Full access administrator role',
		active: true,
		config: {},
		createdAt: new Date('2024-01-01'),
		updatedAt: new Date('2024-01-01'),
		deletedAt: null
	}

	const mockMembership: Membership = {
		id: 'membership-123',
		organization: mockOrganization,
		role: {
			id: mockRole.id,
			name: mockRole.name,
			label: mockRole.label
		},
		status: 'active',
		isOwner: false,
		config: {},
		invitedAt: null,
		joinedAt: new Date('2024-01-01'),
		createdAt: new Date('2024-01-01'),
		updatedAt: new Date('2024-01-01'),
		deletedAt: null
	} as Membership

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('should have membership.create permission', () => {
		expect(MembershipCreateUseCase.permission).toBe('membership.create')
	})

	it('should provide permission validation data', async () => {
		const mockUserForPermission = {
			id: 'user-123',
			email: 'user@example.com',
			name: 'Test User',
			membership: {
				permissions: {
					'membership.create': true,
					'membership.read': true
				}
			}
		}

		const job = {
			getUser: () => mockUserForPermission
		} as unknown as MembershipCreateJobInterface

		const result = await MembershipCreateUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result).toHaveProperty('schema')
		expect(result).toHaveProperty('data')
		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'membership.create' })
	})

	it('should create membership with all provided data', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123',
			isOwner: false,
			status: 'active',
			config: {}
		})

		const result = await useCase.run(job)

		expect(userRepo.findById).toHaveBeenCalledWith('user-123')
		expect(organizationRepo.findById).toHaveBeenCalledWith('org-123')
		expect(roleRepo.findById).toHaveBeenCalledWith('role-123')
		expect(membershipRepo.findByUserAndOrganization).toHaveBeenCalledWith(
			'user-123',
			'org-123'
		)
		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: 'user-123',
				organizationId: 'org-123',
				roleId: 'role-123',
				isOwner: false,
				status: 'active',
				config: {}
			})
		)

		expect(result.data).toEqual(mockMembership)
		expect(result.metadata?.message).toBe('Membership created successfully.')
		expect(result.metadata?.attempts).toBe(1)
	})

	it('should throw error if user not found', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(null)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await expect(useCase.run(job)).rejects.toThrow('User not found')
		await expect(useCase.run(job)).rejects.toMatchObject({ statusCode: 404 })

		expect(organizationRepo.findById).not.toHaveBeenCalled()
	})

	it('should throw error if organization not found', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(null)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await expect(useCase.run(job)).rejects.toThrow('Organization not found')
		await expect(useCase.run(job)).rejects.toMatchObject({ statusCode: 404 })

		expect(roleRepo.findById).not.toHaveBeenCalled()
	})

	it('should throw error if role not found', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(null)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await expect(useCase.run(job)).rejects.toThrow('Role not found')
		await expect(useCase.run(job)).rejects.toMatchObject({ statusCode: 404 })

		expect(membershipRepo.findByUserAndOrganization).not.toHaveBeenCalled()
	})

	it('should throw error if role does not belong to organization', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		const wrongOrgRole = {
			...mockRole,
			organizationId: 'org-456'
		}

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(wrongOrgRole)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await expect(useCase.run(job)).rejects.toThrow(
			'Role is inactive or not assignable'
		)
		await expect(useCase.run(job)).rejects.toMatchObject({ statusCode: 400 })

		expect(membershipRepo.findByUserAndOrganization).not.toHaveBeenCalled()
	})

	it('should throw error if user already has membership in organization', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await expect(useCase.run(job)).rejects.toThrow(
			'User already has a membership in this organization'
		)
		await expect(useCase.run(job)).rejects.toMatchObject({ statusCode: 400 })

		expect(membershipRepo.create).not.toHaveBeenCalled()
	})

	it('should set isOwner to false by default', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await useCase.run(job)

		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				isOwner: false
			})
		)
	})

	it('should reject isOwner explicitly set to true', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123',
			isOwner: true
		})

		await expect(useCase.run(job)).rejects.toThrow(
			'Ownership must be granted through the ownership transfer flow'
		)
		await expect(useCase.run(job)).rejects.toMatchObject({ statusCode: 400 })

		expect(membershipRepo.create).not.toHaveBeenCalled()
	})

	it('should reject inactive roles', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue({ ...mockRole, active: false })

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await expect(useCase.run(job)).rejects.toThrow(
			'Role is inactive or not assignable'
		)

		expect(membershipRepo.create).not.toHaveBeenCalled()
	})

	it('should set status to pending by default', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue({
			...mockMembership,
			status: 'pending',
			joinedAt: null
		})

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await useCase.run(job)

		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				status: 'pending',
				joinedAt: null
			})
		)
	})

	it('should respect status when explicitly set to active', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123',
			status: 'active'
		})

		await useCase.run(job)

		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				status: 'active',
				joinedAt: expect.any(Date)
			})
		)
	})

	it('should set default empty config when not provided', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await useCase.run(job)

		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				config: {}
			})
		)
	})

	it('should preserve provided config object', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		const customConfig = { theme: 'dark', notifications: true }

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue({
			...mockMembership,
			config: customConfig
		})

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123',
			config: customConfig
		})

		await useCase.run(job)

		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				config: customConfig
			})
		)
	})

	it('should validate entities in correct order: user, org, role', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		const callOrder: string[] = []

		userRepo.findById.mockImplementation(() => {
			callOrder.push('user')
			return Promise.resolve(mockUser)
		})

		organizationRepo.findById.mockImplementation(() => {
			callOrder.push('organization')
			return Promise.resolve(mockOrganization)
		})

		roleRepo.findById.mockImplementation(() => {
			callOrder.push('role')
			return Promise.resolve(mockRole)
		})

		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await useCase.run(job)

		expect(callOrder).toEqual(['user', 'organization', 'role'])
	})

	it('should check membership duplication after all validations', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		const callOrder: string[] = []

		userRepo.findById.mockImplementation(() => {
			callOrder.push('user')
			return Promise.resolve(mockUser)
		})

		organizationRepo.findById.mockImplementation(() => {
			callOrder.push('organization')
			return Promise.resolve(mockOrganization)
		})

		roleRepo.findById.mockImplementation(() => {
			callOrder.push('role')
			return Promise.resolve(mockRole)
		})

		membershipRepo.findByUserAndOrganization.mockImplementation(() => {
			callOrder.push('membership-check')
			return Promise.resolve(null)
		})

		membershipRepo.create.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		await useCase.run(job)

		expect(callOrder).toEqual([
			'user',
			'organization',
			'role',
			'membership-check'
		])
	})

	it('should return proper response structure', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123'
		})

		const result = await useCase.run(job)

		expect(result).toHaveProperty('data')
		expect(result).toHaveProperty('metadata')
		expect(result.metadata).toHaveProperty('attempts')
		expect(result.metadata).toHaveProperty('message')
		expect(result.data).toEqual(mockMembership)
	})

	it('should handle pending status without joinedAt', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue({
			...mockMembership,
			status: 'pending',
			joinedAt: null
		})

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123',
			status: 'pending'
		})

		await useCase.run(job)

		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				status: 'pending',
				joinedAt: null
			})
		)
	})

	it('should handle rejected status', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		userRepo.findById.mockResolvedValue(mockUser)
		organizationRepo.findById.mockResolvedValue(mockOrganization)
		roleRepo.findById.mockResolvedValue(mockRole)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue({
			...mockMembership,
			status: 'rejected',
			joinedAt: null
		})

		const job = makeJob({
			userId: 'user-123',
			organizationId: 'org-123',
			roleId: 'role-123',
			status: 'rejected'
		})

		await useCase.run(job)

		expect(membershipRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				status: 'rejected',
				joinedAt: null
			})
		)
	})

	it('should handle multiple users in different organizations', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		const user1 = { ...mockUser, id: 'user-1' }
		const user2 = { ...mockUser, id: 'user-2' }
		const org1 = { ...mockOrganization, id: 'org-1' }
		const org2 = { ...mockOrganization, id: 'org-2' }
		const role1 = { ...mockRole, organizationId: 'org-1', id: 'role-1' }
		const role2 = { ...mockRole, organizationId: 'org-2', id: 'role-2' }

		userRepo.findById.mockResolvedValue(user1)
		organizationRepo.findById.mockResolvedValue(org1)
		roleRepo.findById.mockResolvedValue(role1)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job1 = makeJob(
			{
				userId: 'user-1',
				organizationId: 'org-1',
				roleId: 'role-1'
			},
			'org-1'
		)

		const result1 = await useCase.run(job1)
		expect(result1.data).toEqual(mockMembership)

		vi.clearAllMocks()

		userRepo.findById.mockResolvedValue(user2)
		organizationRepo.findById.mockResolvedValue(org2)
		roleRepo.findById.mockResolvedValue(role2)
		membershipRepo.findByUserAndOrganization.mockResolvedValue(null)
		membershipRepo.create.mockResolvedValue(mockMembership)

		const job2 = makeJob(
			{
				userId: 'user-2',
				organizationId: 'org-2',
				roleId: 'role-2'
			},
			'org-2'
		)

		const result2 = await useCase.run(job2)
		expect(result2.data).toEqual(mockMembership)
	})

	it('should throw ForbiddenError when user targets a different organization', async () => {
		const container = makeContainer()
		const useCase = new MembershipCreateUseCase(container)

		const job = makeJob(
			{
				userId: 'user-123',
				organizationId: 'org-456',
				roleId: 'role-123'
			},
			'org-123'
		)

		await expect(useCase.run(job)).rejects.toThrow(
			'Access to organization resources is forbidden'
		)

		expect(userRepo.findById).not.toHaveBeenCalled()
	})
})
