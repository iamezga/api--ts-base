import { vi } from 'vitest'
const { FakeJobScript } = vi.hoisted(() => {
	class FakeJobScript {
		run(
			_payload: unknown,
			context: { container: DependencyContainer }
		): Promise<unknown> {
			let undeclaredAccess = ''
			try {
				context.container.repositoryManager.get('user')
			} catch (error) {
				undeclaredAccess = error instanceof Error ? error.message : ''
			}
			return Promise.resolve({
				success: true,
				from: 'fake',
				undeclaredAccess,
				repositories: context.container.repositoryManager.getAll()
			})
		}
	}

	return { FakeJobScript }
})

import { jobScriptFactory } from './jobScriptFactory'
import { DependencyContainer } from '@/types/core/dependencyContainer'

vi.mock('@/jobScripts', () => ({
	jobScripts: {
		CleanUpOldSessionsJob: FakeJobScript
	}
}))

vi.mock('@/modules/applicationManifest', () => ({
	applicationManifest: {
		platform: { repositoryAccess: ['session'] }
	}
}))

const container = {
	repositoryManager: {
		get: vi.fn((key: string) => ({ key })),
		getAll: vi.fn(() => ({
			session: { key: 'session' },
			user: { key: 'user' }
		}))
	}
} as unknown as DependencyContainer

describe('jobScriptFactory', () => {
	it('should return an instance of the correct job script for a valid key', () => {
		const script = jobScriptFactory('CleanUpOldSessionsJob', { container })

		expect(typeof script.run).toBe('function')
	})

	it('should scope repository access for job scripts', async () => {
		const script = jobScriptFactory('CleanUpOldSessionsJob', { container })
		const context = { container, logger: {} } as never

		const result = await script.run({}, context)

		expect(result).toMatchObject({
			undeclaredAccess:
				'Platform job cannot access undeclared repository "user"',
			repositories: { session: { key: 'session' } }
		})
	})

	it('should throw an error if the job script key is not found', () => {
		const invalidKey = 'NonExistentJobScript'
		expect(() =>
			jobScriptFactory(
				invalidKey as unknown as Parameters<typeof jobScriptFactory>[0],
				{ container }
			)
		).toThrow(`Job Script with key "${invalidKey}" not found.`)
	})
})
