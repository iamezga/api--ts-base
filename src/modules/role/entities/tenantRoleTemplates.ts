/**
 * Template definitions for the base tenant roles provisioned on organization
 * creation. This is the single source of truth shared by
 * `OrganizationRepository.createWithOwnerBootstrap()` and `prisma/seed.ts`;
 * keep permission keys in sync with the seeded permission catalog.
 */
export interface TenantRoleTemplate {
	key: string
	label: string
	description: string
	permissionKeys: readonly string[]
}

export const TENANT_OWNER_ROLE_KEY = 'admin'

export const TENANT_ROLE_TEMPLATES: readonly TenantRoleTemplate[] = [
	{
		key: TENANT_OWNER_ROLE_KEY,
		label: 'Administrator',
		description: 'Manages the organization, users, and roles.',
		permissionKeys: [
			'auth.login',
			'auth.logout',
			'user.create',
			'user.get',
			'user.list',
			'user.update',
			'user.delete',
			'role.get',
			'role.list',
			'organization.get',
			'organization.list',
			'organization.update',
			'membership.create',
			'membership.get',
			'membership.list',
			'membership.select',
			'membership.update',
			'permission.get',
			'permission.list',
			'audit.get',
			'audit.list',
			'module.get',
			'module.list',
			'task.create',
			'task.get',
			'task.list',
			'task.update',
			'task.delete'
		]
	},
	{
		key: 'editor',
		label: 'Editor',
		description: 'Can create and manage content.',
		permissionKeys: [
			'auth.login',
			'user.get',
			'user.list',
			'role.get',
			'role.list',
			'organization.get',
			'membership.get',
			'membership.list',
			'membership.select',
			'module.get',
			'module.list',
			'task.create',
			'task.get',
			'task.list',
			'task.update'
		]
	},
	{
		key: 'viewer',
		label: 'Viewer',
		description: 'Has read-only access to content.',
		permissionKeys: [
			'auth.login',
			'user.get',
			'user.list',
			'role.get',
			'role.list',
			'organization.get',
			'membership.get',
			'membership.list',
			'membership.select',
			'module.get',
			'module.list',
			'task.get',
			'task.list'
		]
	}
]
