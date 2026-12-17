import { vi } from 'vitest'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import { validator } from '@/services/validationService'
import { AuthenticatedUser } from '@/modules/user/entities/User'
import { authProfileUpdateUseCaseRules } from './authProfileUpdateUseCaseRules'
import { AuthProfileUpdateUseCase } from './AuthProfileUpdateUseCase'
import { AuthProfileUpdateJobInterface } from './AuthProfileUpdateJobInterface'

describe('AuthProfileUpdateUseCase', () => {
	const userRepository = {
		update: vi.fn()
	}
	const logger = createLoggerMock()

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({
				user: userRepository
			}),
			logger
		}) as unknown as DependencyContainer

	const makeUser = (): AuthenticatedUser =>
		({
			id: 'user-123',
			name: 'Old',
			surname: 'Name',
			email: 'user@example.com',
			status: 'active',
			config: { theme: { darkMode: false }, locale: 'en' },
			lastLogin: null,
			createdAt: new Date('2026-01-01'),
			updatedAt: new Date('2026-01-01'),
			deletedAt: null,
			memberships: [],
			membership: undefined
		}) as AuthenticatedUser

	const makeJob = (
		data: {
			name?: string
			surname?: string | null
			config?: Record<string, unknown>
		} = {},
		userOverrides?: Partial<AuthenticatedUser>
	): AuthProfileUpdateJobInterface =>
		({
			getData: () => data,
			getUser: () => ({ ...makeUser(), ...userOverrides }),
			getAttempts: () => 1,
			logger
		}) as unknown as AuthProfileUpdateJobInterface

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('updates name and surname and returns the refreshed user', async () => {
		userRepository.update.mockResolvedValue({
			...makeUser(),
			name: 'New',
			surname: 'Surname'
		})

		const useCase = new AuthProfileUpdateUseCase(makeContainer())
		const result = await useCase.run(
			makeJob({ name: 'New', surname: 'Surname' })
		)

		expect(userRepository.update).toHaveBeenCalledWith('user-123', {
			name: 'New',
			surname: 'Surname'
		})
		expect(result.data.name).toBe('New')
		expect(result.data.surname).toBe('Surname')
		expect(result.data.memberships).toEqual([])
	})

	it('merges config shallowly over the stored config', async () => {
		userRepository.update.mockResolvedValue({
			...makeUser(),
			config: { theme: { darkMode: true }, locale: 'en' }
		})

		const useCase = new AuthProfileUpdateUseCase(makeContainer())
		await useCase.run(makeJob({ config: { theme: { darkMode: true } } }))

		expect(userRepository.update).toHaveBeenCalledWith('user-123', {
			config: { theme: { darkMode: true }, locale: 'en' }
		})
	})

	it('merges config over an empty stored config when user.config is null', async () => {
		userRepository.update.mockResolvedValue({
			...makeUser(),
			config: { theme: { darkMode: true } }
		})

		const useCase = new AuthProfileUpdateUseCase(makeContainer())
		await useCase.run(
			makeJob(
				{ config: { theme: { darkMode: true } } },
				{ config: null as unknown as Record<string, unknown> }
			)
		)

		expect(userRepository.update).toHaveBeenCalledWith('user-123', {
			config: { theme: { darkMode: true } }
		})
	})

	it('allows clearing surname with null', async () => {
		userRepository.update.mockResolvedValue({
			...makeUser(),
			surname: null
		})

		const useCase = new AuthProfileUpdateUseCase(makeContainer())
		const result = await useCase.run(makeJob({ surname: null }))

		expect(userRepository.update).toHaveBeenCalledWith('user-123', {
			surname: null
		})
		expect(result.data.surname).toBeNull()
	})

	it('returns the current user without touching the repository when no fields are provided', async () => {
		const useCase = new AuthProfileUpdateUseCase(makeContainer())
		const result = await useCase.run(makeJob())

		expect(userRepository.update).not.toHaveBeenCalled()
		expect(result.data.id).toBe('user-123')
		expect(result.metadata?.message).toBe('No profile fields to update.')
	})

	it('rejects an empty name through the validation rules', async () => {
		const errors = await validator.validate(
			{ name: '' },
			authProfileUpdateUseCaseRules.data
		)

		expect(errors).not.toEqual([])
		expect(errors[0]).toMatchObject({ field: 'name' })
	})

	it('accepts arbitrary config keys through the validation rules', async () => {
		const errors = await validator.validate(
			{ config: { theme: { darkMode: true }, custom: { nested: [1, 2] } } },
			authProfileUpdateUseCaseRules.data
		)

		expect(errors).toEqual([])
	})
})
