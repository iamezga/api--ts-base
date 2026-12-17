import { describe, expect, it } from 'vitest'
import { applicationRegistry } from '@/modules/applicationManifest'
import { OPERATIONS } from './openApiSpec'

describe('OPERATIONS consistency', () => {
	it('every useCaseId resolves to a registered descriptor', () => {
		for (const operation of OPERATIONS) {
			expect(
				() => applicationRegistry.getUseCase(operation.useCaseId),
				`useCaseId "${operation.useCaseId}" (${operation.method.toUpperCase()} ${operation.path})`
			).not.toThrow()
		}
	})

	it('has no duplicate method+path entries (they would silently overwrite in the spec)', () => {
		const seen = new Set<string>()
		const duplicates: string[] = []
		for (const operation of OPERATIONS) {
			const key = `${operation.method.toUpperCase()} ${operation.path}`
			if (seen.has(key)) duplicates.push(key)
			seen.add(key)
		}
		expect(duplicates).toEqual([])
	})

	it('every operation declares summary, tags and a valid method', () => {
		for (const operation of OPERATIONS) {
			expect(operation.summary.length).toBeGreaterThan(0)
			expect(operation.tags.length).toBeGreaterThan(0)
			expect(['get', 'post', 'patch', 'delete']).toContain(operation.method)
			expect(operation.path).toMatch(/^\//)
		}
	})
})
