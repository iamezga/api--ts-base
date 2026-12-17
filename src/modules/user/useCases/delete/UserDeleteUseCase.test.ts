import { NotFoundError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { vi } from 'vitest'
import { UserDeleteJobInterface } from './UserDeleteJobInterface'
import { UserDeleteUseCase } from './UserDeleteUseCase'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('UserDeleteUseCase', () => {
	const userRepo = { findById: vi.fn(), delete: vi.fn() }
	const membershipRepo = {
		findAllByUser: vi.fn(),
		countOwnersByOrganization: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepo,
				membership: membershipRepo
			})
		}) as unknown as DependencyContainer

	const makeJob = (id = 'user-2'): UserDeleteJobInterface =>
		({
			getData: () => ({ id }),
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
					permissions: { 'user.delete': {} }
				}
			}),
			logger
		}) as unknown as UserDeleteJobInterface

	const existingUser = {
		id: 'user-2',
		name: 'Test',
		surname: null,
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

	it('has the user.delete permission', () => {
		expect(UserDeleteUseCase.permission).toBe('user.delete')
	})

	it('soft-deletes a user successfully', async () => {
		userRepo.findById.mockResolvedValue(existingUser)
		userRepo.delete.mockResolvedValue(true)
		membershipRepo.findAllByUser.mockResolvedValue([])

		const result = await new UserDeleteUseCase(makeContainer()).run(makeJob())

		expect(userRepo.delete).toHaveBeenCalledWith('user-2')
		expect(result.data).toEqual({ deleted: true })
	})

	it('throws NotFoundError when the user does not exist', async () => {
		userRepo.findById.mockResolvedValue(null)

		await expect(
			new UserDeleteUseCase(makeContainer()).run(makeJob('missing'))
		).rejects.toBeInstanceOf(NotFoundError)
		expect(userRepo.delete).not.toHaveBeenCalled()
	})

	it('rejects deleting the only owner of an organization', async () => {
		userRepo.findById.mockResolvedValue(existingUser)
		membershipRepo.findAllByUser.mockResolvedValue([
			{
				id: 'owner-membership',
				isOwner: true,
				organization: { id: 'org-1' }
			}
		])
		membershipRepo.countOwnersByOrganization.mockResolvedValue(1)

		await expect(
			new UserDeleteUseCase(makeContainer()).run(makeJob())
		).rejects.toThrow('Cannot delete the only owner of an organization')
		expect(userRepo.delete).not.toHaveBeenCalled()
	})

	it('ignores non-owner memberships when checking ownership', async () => {
		userRepo.findById.mockResolvedValue(existingUser)
		userRepo.delete.mockResolvedValue(true)
		membershipRepo.findAllByUser.mockResolvedValue([
			{
				id: 'member-membership',
				isOwner: false,
				organization: { id: 'org-1' }
			}
		])

		const result = await new UserDeleteUseCase(makeContainer()).run(makeJob())

		expect(membershipRepo.countOwnersByOrganization).not.toHaveBeenCalled()
		expect(userRepo.delete).toHaveBeenCalledWith('user-2')
		expect(result.data).toEqual({ deleted: true })
	})

	it('allows deleting an owner when another owner exists', async () => {
		userRepo.findById.mockResolvedValue(existingUser)
		userRepo.delete.mockResolvedValue(true)
		membershipRepo.findAllByUser.mockResolvedValue([
			{
				id: 'owner-membership',
				isOwner: true,
				organization: { id: 'org-1' }
			}
		])
		membershipRepo.countOwnersByOrganization.mockResolvedValue(2)

		const result = await new UserDeleteUseCase(makeContainer()).run(makeJob())

		expect(userRepo.delete).toHaveBeenCalledWith('user-2')
		expect(result.data).toEqual({ deleted: true })
	})

	it('should provide permission validation data', async () => {
		const job = {
			getUser: () => ({
				id: 'user-123',
				membership: { permissions: { 'user.delete': true } }
			})
		} as unknown as UserDeleteJobInterface

		const result = await UserDeleteUseCase.getPermissionValidationData(
			job,
			{} as unknown as DependencyContainer
		)

		expect(result.schema).toHaveProperty('permission')
		expect(result.data).toEqual({ permission: 'user.delete' })
	})
})
