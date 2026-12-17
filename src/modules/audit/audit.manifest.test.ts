import { describe, expect, it } from 'vitest'
import {
	createContainerMock,
	instantiateRepositoryBinding
} from '@/test-utils/mocks'
import { auditManifest } from './audit.manifest'
import { MongoAuditRepository } from './repository/MongoAuditRepository'
import { PostgresAuditRepository } from './repository/PostgresAuditRepository'

describe('audit manifest repository bindings', () => {
	it('instantiates the bound repository for each provider', () => {
		const container = createContainerMock()
		const expected = {
			mongo: MongoAuditRepository,
			postgres: PostgresAuditRepository
		} as const

		for (const binding of auditManifest.repositories) {
			expect(instantiateRepositoryBinding(binding, container)).toBeInstanceOf(
				expected[binding.provider]
			)
		}
	})
})
