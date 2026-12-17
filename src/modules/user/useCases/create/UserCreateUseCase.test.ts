import { vi } from 'vitest'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { UserCreateJobInterface } from './UserCreateJobInterface'
import { UserCreateUseCase } from './UserCreateUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'

describe('UserCreateUseCase', () => {
	const userRepo = {
		findByEmail: vi.fn(),
		create: vi.fn()
	}

	const argon2 = {
		hash: vi.fn().mockResolvedValue('hashed-password')
	}

	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepo
			}),
			libs: { argon2 }
		}) as unknown as DependencyContainer

	const makeJob = (data: Record<string, unknown>): UserCreateJobInterface =>
		({
			getData: () => data,
			getId: () => 'test-job-id',
			logger,
			getAttempts: () => 1,
			getUser: () => null
		}) as unknown as UserCreateJobInterface

	const mockUser = {
		id: 'user-123',
		email: 'newuser@example.com',
		name: 'New User',
		status: 'active',
		createdAt: new Date('2024-01-01'),
		updatedAt: new Date('2024-01-01'),
		deletedAt: null
	}

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('should have user.create permission', () => {
		expect(UserCreateUseCase.permission).toBe('user.create')
	})

	it('should create user successfully', async () => {
		const container = makeContainer()
		const useCase = new UserCreateUseCase(container)

		userRepo.findByEmail.mockResolvedValue(null)
		userRepo.create.mockResolvedValue(mockUser)

		const job = makeJob({
			email: 'newuser@example.com',
			password: 'SecurePass123',
			name: 'New User',
			config: {}
		})

		const result = await useCase.run(job)

		expect(userRepo.findByEmail).toHaveBeenCalledWith('newuser@example.com')
		expect(argon2.hash).toHaveBeenCalledWith('SecurePass123')
		expect(userRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				email: 'newuser@example.com',
				name: 'New User',
				status: 'active'
			})
		)
		expect(result.data).toEqual(mockUser)
		expect(result.metadata?.message).toBe('User created successfully.')
	})

	it('should always create users as active', async () => {
		const container = makeContainer()
		const useCase = new UserCreateUseCase(container)

		userRepo.findByEmail.mockResolvedValue(null)
		userRepo.create.mockResolvedValue({ ...mockUser, status: 'active' })

		const job = makeJob({
			email: 'pending@example.com',
			password: 'SecurePass123',
			name: 'Pending User',
			active: false
		})

		await useCase.run(job)

		expect(userRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({ status: 'active' })
		)
	})

	it('should default to empty config when not provided', async () => {
		const container = makeContainer()
		const useCase = new UserCreateUseCase(container)

		userRepo.findByEmail.mockResolvedValue(null)
		userRepo.create.mockResolvedValue(mockUser)

		const job = makeJob({
			email: 'pending@example.com',
			password: 'SecurePass123',
			name: 'Pending User'
		})

		await useCase.run(job)

		expect(userRepo.create).toHaveBeenCalledWith(
			expect.objectContaining({
				email: 'pending@example.com',
				status: 'active',
				config: {}
			})
		)
	})

	it('should throw BadRequestError (400) if email already in use', async () => {
		const container = makeContainer()
		const useCase = new UserCreateUseCase(container)

		userRepo.findByEmail.mockResolvedValue({ id: 'existing-user' })

		const job = makeJob({
			email: 'existing@example.com',
			password: 'SecurePass123',
			name: 'Test User',
			config: {}
		})

		await expect(useCase.run(job)).rejects.toThrow('Email already in use')
		await expect(useCase.run(job)).rejects.toMatchObject({ statusCode: 400 })

		expect(userRepo.create).not.toHaveBeenCalled()
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'user.create': true } }
			})
		} as unknown as UserCreateJobInterface

		const result = await UserCreateUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'user.create' })
	})
})
