import { vi } from 'vitest'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { createContainerMock, createLoggerMock } from '@/test-utils/mocks'
import { OrganizationRepository } from './OrganizationRepository'

vi.mock('@/modules/role/entities/tenantRoleTemplates', () => ({
	TENANT_OWNER_ROLE_NAME: 'admin',
	TENANT_ROLE_TEMPLATES: [
		{
			name: 'editor',
			label: 'Editor',
			description: 'Can create and manage content.',
			permissionKeys: ['task.get']
		}
	]
}))

describe('OrganizationRepository.createWithOwnerBootstrap edge cases', () => {
	it('skips role permissions with no resolved keys and fails without an owner template', async () => {
		const transaction = {
			organization: {
				create: vi.fn().mockResolvedValue({
					id: 'org-1',
					name: 'Org1',
					slug: 'org1',
					email: null,
					phone: null,
					address: null,
					timezone: 'UTC',
					config: {},
					createdAt: new Date(),
					updatedAt: new Date(),
					deletedAt: null
				})
			},
			permission: { findMany: vi.fn().mockResolvedValue([]) },
			role: { create: vi.fn().mockResolvedValue({ id: 'role-editor' }) },
			rolePermission: { createMany: vi.fn() },
			membership: { create: vi.fn() }
		}
		const dbMock = {
			$transaction: vi.fn(
				async (operation: (tx: typeof transaction) => Promise<unknown>) =>
					operation(transaction)
			)
		}
		const containerMock = createContainerMock({
			logger: createLoggerMock()
		}) as unknown as DependencyContainer
		const repository = new OrganizationRepository(
			dbMock as unknown as ConstructorParameters<
				typeof OrganizationRepository
			>[0],
			containerMock
		)

		await expect(
			repository.createWithOwnerBootstrap(
				{ name: 'Org1', slug: 'org1' },
				'user-1'
			)
		).rejects.toThrow('Owner role template is not configured')

		expect(transaction.rolePermission.createMany).not.toHaveBeenCalled()
		expect(transaction.membership.create).not.toHaveBeenCalled()
	})
})
