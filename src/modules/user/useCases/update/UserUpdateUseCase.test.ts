import { BadRequestError, NotFoundError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { UserUpdateJobInterface } from './UserUpdateJobInterface'
import { UserUpdateUseCase } from './UserUpdateUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('UserUpdateUseCase', () => {
	const userRepo = {
		findById: vi.fn(),
		findByEmail: vi.fn(),
		update: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({ user: userRepo })
		}) as unknown as DependencyContainer

	const makeJob = (data: Record<string, unknown>): UserUpdateJobInterface =>
		({
			getData: () => data,
			getAttempts: () => 1,
			getUser: () => ({
				id: 'actor-1',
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
					permissions: { 'user.update': {} }
				}
			}),
			logger
		}) as unknown as UserUpdateJobInterface

	const existingUser = {
		id: 'user-2',
		name: 'Old',
		surname: null,
		email: 'old@example.com',
		status: 'active',
		lastLogin: null,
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

	it('has the user.update permission', () => {
		expect(UserUpdateUseCase.permission).toBe('user.update')
	})

	it('updates a user successfully', async () => {
		const updatedUser = { ...existingUser, name: 'New', status: 'active' }
		userRepo.findById.mockResolvedValue(existingUser)
		userRepo.update.mockResolvedValue(updatedUser)

		const result = await new UserUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'user-2', name: 'New', status: 'active' })
		)

		expect(userRepo.update).toHaveBeenCalledWith('user-2', {
			name: 'New',
			status: 'active'
		})
		expect(result.data).toEqual(updatedUser)
		expect(result.metadata?.message).toBe('User updated successfully.')
	})

	it('throws NotFoundError when the user does not exist', async () => {
		userRepo.findById.mockResolvedValue(null)

		await expect(
			new UserUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'missing', name: 'New' })
			)
		).rejects.toThrow(NotFoundError)
	})

	it('updates the email when the new one is not taken', async () => {
		const updatedUser = { ...existingUser, email: 'new@example.com' }
		userRepo.findById.mockResolvedValue(existingUser)
		userRepo.findByEmail.mockResolvedValue(null)
		userRepo.update.mockResolvedValue(updatedUser)

		const result = await new UserUpdateUseCase(makeContainer()).run(
			makeJob({ id: 'user-2', email: 'new@example.com' })
		)

		expect(userRepo.findByEmail).toHaveBeenCalledWith('new@example.com')
		expect(userRepo.update).toHaveBeenCalledWith('user-2', {
			email: 'new@example.com'
		})
		expect(result.data).toEqual(updatedUser)
	})

	it('throws BadRequestError when the new email is already used', async () => {
		userRepo.findById.mockResolvedValue(existingUser)
		userRepo.findByEmail.mockResolvedValue({ id: 'another-user' })

		await expect(
			new UserUpdateUseCase(makeContainer()).run(
				makeJob({ id: 'user-2', email: 'taken@example.com' })
			)
		).rejects.toBeInstanceOf(BadRequestError)
		expect(userRepo.update).not.toHaveBeenCalled()
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'user.update': true } }
			})
		} as unknown as UserUpdateJobInterface

		const result = await UserUpdateUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'user.update' })
	})
})
