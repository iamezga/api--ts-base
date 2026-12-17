import { describe, expect, it, vi } from 'vitest'
import { createScopedRepositoryManager } from './scopedRepositoryManager'
import type { RepositoryManager } from './repositoryManager'

describe('createScopedRepositoryManager', () => {
	const manager = {
		get: vi.fn((key: string) => ({ key })),
		getAll: vi.fn(() => ({
			session: { key: 'session' },
			user: { key: 'user' }
		}))
	} as unknown as RepositoryManager

	it('allows declared repositories', () => {
		const scoped = createScopedRepositoryManager(
			manager,
			['session'],
			'Module "auth"'
		)

		expect(scoped.get('session')).toEqual({ key: 'session' })
	})

	it('rejects undeclared repositories', () => {
		const scoped = createScopedRepositoryManager(
			manager,
			['session'],
			'Module "auth"'
		)

		expect(() => scoped.get('user')).toThrow(
			'Module "auth" cannot access undeclared repository "user"'
		)
	})

	it('filters getAll to allowed repositories', () => {
		const scoped = createScopedRepositoryManager(
			manager,
			['session'],
			'Module "auth"'
		)

		expect(scoped.getAll()).toEqual({
			session: { key: 'session' }
		})
	})
})
