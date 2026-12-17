import { vi } from 'vitest'
import { NotFoundError } from '../../../../errors'
import { DependencyContainer } from '../../../../types/core/dependencyContainer'
import { Module } from '../../entities/Module'
import { ModuleGetJobInterface } from './ModuleGetJobInterface'
import { ModuleGetUseCase } from './ModuleGetUseCase'
import { createRepositoryManagerMock } from '@/test-utils/mocks'
import { resetTestSingletons } from '@/test-utils/resetSingletons'

describe('ModuleGetUseCase', () => {
	const moduleRepo = { findById: vi.fn() }

	const makeContainer = (): DependencyContainer =>
		({
			repositoryManager: createRepositoryManagerMock({ module: moduleRepo })
		}) as unknown as DependencyContainer

	const makeJob = (id = 'mod1'): ModuleGetJobInterface =>
		({
			getData: () => ({ id }),
			getAttempts: () => 1,
			getUser: () => ({})
		}) as unknown as ModuleGetJobInterface

	const mockModule: Module = {
		id: 'mod1',
		key: 'users',
		label: 'User Management',
		active: true,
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

	it('has the module.get permission', () => {
		expect(ModuleGetUseCase.permission).toBe('module.get')
	})

	it('exposes explicit permission and validation schema', async () => {
		const result = await ModuleGetUseCase.getPermissionValidationData(
			{
				getUser: () => ({
					membership: {
						permissions: { 'module.get': { key: 'module.get' } }
					}
				})
			} as unknown as ModuleGetJobInterface,
			{} as unknown as DependencyContainer
		)

		expect(result).toEqual({
			schema: {
				permission: { type: 'enum', values: ['module.get'] }
			},
			data: { permission: 'module.get' }
		})
	})

	it('returns the module by id', async () => {
		moduleRepo.findById.mockResolvedValue(mockModule)

		const result = await new ModuleGetUseCase(makeContainer()).run(
			makeJob('mod1')
		)

		expect(moduleRepo.findById).toHaveBeenCalledWith('mod1')
		expect(result.data).toEqual(mockModule)
		expect(result.metadata?.attempts).toBe(1)
	})

	it('throws NotFoundError when the module does not exist', async () => {
		moduleRepo.findById.mockResolvedValue(null)

		await expect(
			new ModuleGetUseCase(makeContainer()).run(makeJob('missing'))
		).rejects.toThrow(NotFoundError)
	})
})
