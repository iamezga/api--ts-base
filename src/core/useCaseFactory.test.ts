import { vi } from 'vitest'
import { useCaseFactory } from '../core/useCaseFactory'
import { applicationRegistry } from '@/modules/applicationManifest'
import type { ModuleManifest } from '@/core/registry'
import { DependencyContainer } from '../types/core/dependencyContainer'
import { JobInterface } from '../types/job/JobInterface'
import { UseCaseInterface } from '../types/useCase/UseCaseInterface'
import { UseCaseResponseInterface } from '../types/useCase/UseCaseResponseInterface'

vi.mock('@/modules/applicationManifest', () => {
	class FakeUseCase implements UseCaseInterface {
		permission?: string | undefined
		container: DependencyContainer
		options?: Record<string, unknown>
		constructor(
			container: DependencyContainer,
			options?: Record<string, unknown>
		) {
			this.container = container
			this.options = options
		}
		async run(_job: JobInterface): Promise<UseCaseResponseInterface> {
			return { data: {} }
		}
	}
	return {
		applicationRegistry: {
			getUseCase: vi.fn((id: string) => {
				if (id === 'test.test') {
					return { id: 'test.test', handler: FakeUseCase, rules: { data: {} } }
				}
				throw new Error(`Use case "${id}" is not registered`)
			}),
			getUseCaseModule: vi.fn(() => ({
				key: 'test',
				kind: 'domain',
				consumes: [],
				useCases: [],
				repositories: []
			}))
		}
	}
})

vi.mock('@/core/dependencyContainer', async () => {
	const originalModule = await import('@/core/dependencyContainer')
	return {
		...originalModule,
		getContainer: vi.fn(
			() =>
				({
					mocked: true,
					repositoryManager: {
						get: vi.fn(),
						getAll: vi.fn(() => ({}))
					}
				}) as unknown as DependencyContainer
		)
	}
})

describe('useCaseFactory', () => {
	let containerMock: DependencyContainer
	const useCaseName = 'test.test' as Parameters<typeof useCaseFactory>[0]

	beforeEach(() => {
		containerMock = {
			someValue: true,
			repositoryManager: {
				get: vi.fn(),
				getAll: vi.fn(() => ({}))
			}
		} as unknown as DependencyContainer
	})

	it('should return a use case instance for a valid use case name', () => {
		const useCase = useCaseFactory(useCaseName, {
			container: containerMock
		})
		const testUseCase = useCase as unknown as {
			container: DependencyContainer
			options?: Record<string, unknown>
		}

		expect(useCase).toBeDefined()
		expect(typeof useCase.run).toBe('function')
		expect(testUseCase.container).toMatchObject({
			someValue: true
		})
		expect(testUseCase.options).toBeUndefined()
	})
	it('should return a use case instance without use case options', () => {
		const useCase = useCaseFactory(useCaseName)
		const testUseCase = useCase as unknown as {
			container: DependencyContainer
			options?: Record<string, unknown>
		}

		expect(useCase).toBeDefined()
		expect(typeof useCase.run).toBe('function')
		expect(testUseCase.container).toBeDefined()
		expect(testUseCase.options).toBeUndefined()
	})

	it('should scope undeclared repository access inside a use case', () => {
		const useCase = useCaseFactory(useCaseName, {
			container: containerMock
		})
		const testUseCase = useCase as unknown as {
			container: DependencyContainer
		}

		expect(() => testUseCase.container.repositoryManager.get('user')).toThrow(
			'Module "test" cannot access undeclared repository "user"'
		)
	})

	it('should derive own repository keys from module bindings', () => {
		vi.mocked(applicationRegistry.getUseCaseModule).mockReturnValueOnce({
			key: 'test',
			kind: 'domain',
			consumes: ['session'],
			useCases: [],
			repositories: [
				{
					key: 'user',
					provider: 'postgres',
					create: () => ({})
				},
				null,
				'invalid',
				{ provider: 'postgres' },
				{ key: 42, provider: 'postgres', create: () => ({}) }
			]
		} as unknown as ModuleManifest)

		const useCase = useCaseFactory(useCaseName, {
			container: containerMock
		})
		const testUseCase = useCase as unknown as {
			container: DependencyContainer
		}

		expect(() =>
			testUseCase.container.repositoryManager.get('user')
		).not.toThrow()
		expect(containerMock.repositoryManager.get).toHaveBeenCalledWith('user')
		expect(() =>
			testUseCase.container.repositoryManager.get('session')
		).not.toThrow()
		expect(() => testUseCase.container.repositoryManager.get('task')).toThrow(
			'Module "test" cannot access undeclared repository "task"'
		)
	})

	it('should pass options to the use case instance', () => {
		const options = { key: 'value' }
		const useCase = useCaseFactory(useCaseName, {
			container: containerMock,
			options
		})
		const testUseCase = useCase as unknown as {
			options?: Record<string, unknown>
		}

		expect(testUseCase.options).toBe(options)
	})

	it('should use default container if not provided', () => {
		const useCase = useCaseFactory(useCaseName)
		const testUseCase = useCase as unknown as { container: DependencyContainer }

		expect(testUseCase.container).toMatchObject({
			mocked: true
		})
	})

	it('should throw an error if use case name does not exist', () => {
		expect(() =>
			useCaseFactory('NON_EXISTENT_USECASE' as unknown as typeof useCaseName, {
				container: containerMock
			})
		).toThrow('Use case "NON_EXISTENT_USECASE" not found.')
	})
})
