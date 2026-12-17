import { vi } from 'vitest'
import { validateUseCases } from './useCaseValidator'

const state = vi.hoisted(() => ({
	modules: [] as Array<{
		key: string
		useCases: Array<{
			id: string
			handler: {
				new (container: unknown): unknown
				readonly permission?: string
				readonly getPermissionValidationData?: unknown
			}
		}>
		repositories: unknown[]
	}>
}))

vi.mock('@/modules/applicationManifest', () => ({
	applicationManifest: {
		modules: state.modules
	}
}))

vi.mock('@/core/dependencyContainer', () => ({
	getContainer: vi.fn(() => ({ mocked: true }))
}))

describe('useCaseValidator', () => {
	beforeEach(() => {
		state.modules.splice(0)
	})

	it('passes when every registered use case instantiates', () => {
		class TestUseCase {
			constructor(_container: unknown) {}
		}
		state.modules.push({
			key: 'test',
			useCases: [{ id: 'test.create', handler: TestUseCase }],
			repositories: []
		})

		expect(() => validateUseCases()).not.toThrow()
	})

	it('fails when a registered use case cannot be instantiated', () => {
		class BrokenUseCase {
			constructor(_container: unknown) {
				throw new Error('constructor failed')
			}
		}
		state.modules.push({
			key: 'test',
			useCases: [{ id: 'test.create', handler: BrokenUseCase }],
			repositories: []
		})

		expect(() => validateUseCases()).toThrow(
			/Use case "test.create" could not be instantiated: constructor failed/
		)
	})

	it('formats non-Error throws via String(error)', () => {
		class BrokenUseCase {
			constructor(_container: unknown) {
				throw 'plain string failure'
			}
		}
		state.modules.push({
			key: 'test',
			useCases: [{ id: 'test.create', handler: BrokenUseCase }],
			repositories: []
		})

		expect(() => validateUseCases()).toThrow(
			/Use case "test\.create" could not be instantiated: plain string failure/
		)
	})

	it('reports multiple instantiation failures', () => {
		class BrokenOne {
			constructor(_container: unknown) {
				throw new Error('one failed')
			}
		}
		class BrokenTwo {
			constructor(_container: unknown) {
				throw new Error('two failed')
			}
		}
		state.modules.push({
			key: 'test',
			useCases: [
				{ id: 'test.one', handler: BrokenOne },
				{ id: 'test.two', handler: BrokenTwo }
			],
			repositories: []
		})

		expect(() => validateUseCases()).toThrow(/Use case validation failed/)
		expect(() => validateUseCases()).toThrow(/test\.one/)
		expect(() => validateUseCases()).toThrow(/test\.two/)
	})
})
