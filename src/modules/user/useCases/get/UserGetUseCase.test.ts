import { NotFoundError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { UserGetJobInterface } from './UserGetJobInterface'
import { UserGetUseCase } from './UserGetUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('UserGetUseCase', () => {
	const userRepo = { findById: vi.fn() }
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({ user: userRepo })
		}) as unknown as DependencyContainer

	const makeJob = (id = 'user-2') =>
		({
			getData: () => ({ id }),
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
					permissions: { 'user.get': {} }
				}
			}),
			logger
		}) as unknown as UserGetJobInterface

	const mockUser = {
		id: 'user-2',
		name: 'Test',
		surname: 'User',
		email: 'test@example.com',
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

	it('has the user.get permission', () => {
		expect(UserGetUseCase.permission).toBe('user.get')
	})

	it('gets a user by id', async () => {
		userRepo.findById.mockResolvedValue(mockUser)
		const result = await new UserGetUseCase(makeContainer()).run(makeJob())

		expect(userRepo.findById).toHaveBeenCalledWith('user-2')
		expect(result.data).toEqual(mockUser)
	})

	it('throws NotFoundError when the user does not exist', async () => {
		userRepo.findById.mockResolvedValue(null)

		await expect(
			new UserGetUseCase(makeContainer()).run(makeJob('missing'))
		).rejects.toMatchObject({ statusCode: 404 })
		await expect(
			new UserGetUseCase(makeContainer()).run(makeJob('missing'))
		).rejects.toThrow(NotFoundError)
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'user.get': true } }
			})
		} as unknown as UserGetJobInterface

		const result = await UserGetUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'user.get' })
	})
})
