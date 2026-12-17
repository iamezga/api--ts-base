import { OrganizationMapper } from './OrganizationMapper'

type MapperInput = Parameters<OrganizationMapper['mapToDomain']>[0]

const baseRecord = {
	id: 'org-1',
	name: 'Acme',
	slug: 'acme',
	email: 'info@acme.com',
	phone: null,
	address: null,
	timezone: 'UTC',
	config: {},
	createdAt: new Date('2026-01-01'),
	updatedAt: new Date('2026-01-01'),
	deletedAt: null
} as const

describe('OrganizationMapper', () => {
	const mapper = new OrganizationMapper()

	it('maps a record to a domain organization', () => {
		const result = mapper.mapToDomain({ ...baseRecord } as MapperInput)

		expect(result).toEqual({
			id: 'org-1',
			name: 'Acme',
			slug: 'acme',
			email: 'info@acme.com',
			phone: null,
			address: null,
			timezone: 'UTC',
			config: {},
			createdAt: new Date('2026-01-01'),
			updatedAt: new Date('2026-01-01'),
			deletedAt: null
		})
	})
})
