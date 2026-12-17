import { PrismaPg } from '@prisma/adapter-pg'
import { hash } from 'argon2' // Use argon2 for password hashing
import { config as dotenvConfig } from 'dotenv'
import {
	Module,
	Organization,
	Permission,
	Prisma,
	PrismaClient,
	Role
} from '../src/generated/prisma/client'
import { TENANT_ROLE_TEMPLATES } from '../src/modules/role/entities/tenantRoleTemplates'

dotenvConfig()

// Define an interface for the module data to ensure type safety
interface IModuleSeedData {
	key: string
	label: string
	core: boolean
}

// Define an interface for the permission data to ensure type safety
interface IPermissionSeedData {
	key: string
	label: string
	description: string
	scope: string
	moduleId?: string // Optional for GLOBAL scope permissions
	config?: Record<string, unknown>
	active: boolean
}

// Initialize the Prisma Client
const adapter = new PrismaPg({
	connectionString: process.env.POSTGRES_URL
})
const prisma = new PrismaClient({ adapter })

async function main(): Promise<void> {
	console.log('Starting database seeding...')

	// --- CREATE MODULES ---
	console.log('\n--- Creating Modules ---')
	const modulesData: IModuleSeedData[] = [
		{ key: 'core', label: 'Core', core: true },
		{ key: 'users', label: 'User Management', core: true },
		{ key: 'roles', label: 'Role Management', core: true },
		{ key: 'permissions', label: 'Permission Management', core: true },
		{ key: 'organizations', label: 'Organization Management', core: true },
		{ key: 'memberships', label: 'Membership Management', core: true },
		{ key: 'audit', label: 'Audit Log', core: true },
		{ key: 'tasks', label: 'Task Management', core: false }
	]

	const createdModules: Module[] = []
	for (const moduleSeed of modulesData) {
		const module: Module = await prisma.module.upsert({
			where: { key: moduleSeed.key },
			update: {
				label: moduleSeed.label,
				active: true,
				deletedAt: null
			},
			create: { key: moduleSeed.key, label: moduleSeed.label }
		})
		createdModules.push(module)
		console.log(`Module created/updated: ${module.label} (Key: ${module.key})`)
	}

	const usersModule: Module | undefined = createdModules.find(
		m => m.key === 'users'
	)
	const rolesModule: Module | undefined = createdModules.find(
		m => m.key === 'roles'
	)
	const permissionsModule: Module | undefined = createdModules.find(
		m => m.key === 'permissions'
	)
	const organizationsModule: Module | undefined = createdModules.find(
		m => m.key === 'organizations'
	)
	const membershipsModule: Module | undefined = createdModules.find(
		m => m.key === 'memberships'
	)
	const auditModule: Module | undefined = createdModules.find(
		m => m.key === 'audit'
	)
	const coreModule: Module | undefined = createdModules.find(
		m => m.key === 'core'
	)
	const tasksModule: Module | undefined = createdModules.find(
		m => m.key === 'tasks'
	)

	// --- CREATE ORGANIZATIONS ---
	console.log('\n--- Creating Organizations ---')
	const tenantOrg1: Organization =
		(await prisma.organization.findUnique({ where: { slug: 'innovatech' } })) ??
		(await prisma.organization.create({
			data: {
				name: 'Innovatech Solutions',
				slug: 'innovatech',
				timezone: 'Europe/Madrid'
			}
		}))
	const tenantOrg2: Organization =
		(await prisma.organization.findUnique({ where: { slug: 'quantum' } })) ??
		(await prisma.organization.create({
			data: {
				name: 'Quantum Dynamics',
				slug: 'quantum',
				timezone: 'America/New_York'
			}
		}))
	console.log(
		`Tenant organizations created/updated: ${tenantOrg1.name}, ${tenantOrg2.name}`
	)

	// --- CREATE PERMISSIONS ---
	console.log('\n--- Creating Permissions ---')
	const permissionsData: IPermissionSeedData[] = [
		{
			key: 'auth.login',
			label: 'Login Authentication',
			description: 'Allows users to log into the system.',
			scope: 'MODULE',
			moduleId: coreModule?.id,
			active: true,
			config: {
				conditions: {
					timezones: {
						enabled: false,
						values: ['Europe/Madrid']
					},
					// ^ Geographic restriction: user can only login from these timezones.
					// Use case: Compliance, security, prevent unauthorized location access.
					// Validation: Requires client to send X-Timezone header (e.g., 'Europe/Madrid').
					//   - Frontend: Intl.DateTimeFormat().resolvedOptions().timeZone
					//   - Header: axios.defaults.headers.common['X-Timezone'] = timezone
					// If enabled=true and X-Timezone header is missing, login will fail.
					// To allow travel: add user's current timezone to allowed values list.
					// NOTE: This validates WHERE user is (geographic), not WHEN (use accessTime for that).
					accessDays: {
						enabled: true,
						values: [
							'Monday',
							'Tuesday',
							'Wednesday',
							'Thursday',
							'Friday',
							'Saturday',
							'Sunday'
						]
					},
					accessTime: {
						enabled: true,
						options: {
							from: '09:00',
							to: '18:00'
						}
					}
					// ^ Time restriction: always evaluated in organization's timezone.
					// Example: User in London (20:00) trying to login when it's 21:00 in Madrid
					// will be rejected if accessTime.to is '18:00' (Madrid time).
				},
				maxSessionTime: 86400, // seconds (24 hours)
				maxInactivityTime: 86400, // seconds (24 hours)
				allowMultipleSessions: true
			}
		},
		{
			key: 'auth.logout',
			label: 'Logout',
			description: 'Allows users to log out of the system.',
			scope: 'MODULE',
			moduleId: coreModule?.id,
			active: true
		},
		{
			key: 'user.create',
			label: 'Create Users',
			description: 'Allows creating new users in the system.',
			scope: 'MODULE',
			moduleId: usersModule?.id,
			active: true
		},
		{
			key: 'user.get',
			label: 'Get User',
			description: 'Allows retrieving a single user by ID.',
			scope: 'MODULE',
			moduleId: usersModule?.id,
			active: true
		},
		{
			key: 'user.list',
			label: 'List Users',
			description: 'Allows listing users with pagination and filters.',
			scope: 'MODULE',
			moduleId: usersModule?.id,
			active: true
		},
		{
			key: 'user.update',
			label: 'Update Users',
			description: 'Allows modifying information of existing users.',
			scope: 'MODULE',
			moduleId: usersModule?.id,
			active: true
		},
		{
			key: 'user.delete',
			label: 'Delete Users',
			description: 'Allows soft-deleting users from the system.',
			scope: 'MODULE',
			moduleId: usersModule?.id,
			active: true
		},
		{
			key: 'role.get',
			label: 'Get Role',
			description: 'Allows retrieving a single role by ID.',
			scope: 'MODULE',
			moduleId: rolesModule?.id,
			active: true
		},
		{
			key: 'role.list',
			label: 'List Roles',
			description: 'Allows listing roles with pagination and filters.',
			scope: 'MODULE',
			moduleId: rolesModule?.id,
			active: true
		},
		{
			key: 'organization.get',
			label: 'Get Organization',
			description: 'Allows retrieving a single organization by ID.',
			scope: 'MODULE',
			moduleId: organizationsModule?.id,
			active: true
		},
		{
			key: 'organization.list',
			label: 'List Organizations',
			description: 'Allows listing organizations with pagination and filters.',
			scope: 'MODULE',
			moduleId: organizationsModule?.id,
			active: true
		},
		{
			key: 'organization.update',
			label: 'Update Organization',
			description: 'Allows modifying organization settings and information.',
			scope: 'MODULE',
			moduleId: organizationsModule?.id,
			active: true
		},
		{
			key: 'membership.create',
			label: 'Create Membership',
			description: 'Allows adding a user to an organization.',
			scope: 'MODULE',
			moduleId: membershipsModule?.id,
			active: true
		},
		{
			key: 'membership.get',
			label: 'Get Membership',
			description: 'Allows retrieving a single membership by ID.',
			scope: 'MODULE',
			moduleId: membershipsModule?.id,
			active: true
		},
		{
			key: 'membership.list',
			label: 'List Memberships',
			description: 'Allows listing memberships with pagination and filters.',
			scope: 'MODULE',
			moduleId: membershipsModule?.id,
			active: true
		},
		{
			key: 'membership.select',
			label: 'Select Active Membership',
			description: 'Allows a user to switch their active organization context.',
			scope: 'GLOBAL',
			active: true
		},
		{
			key: 'membership.update',
			label: 'Update Membership',
			description:
				'Allows updating a membership role, status and configuration.',
			scope: 'MODULE',
			moduleId: membershipsModule?.id,
			active: true
		},
		{
			key: 'permission.get',
			label: 'Get Permission',
			description: 'Allows retrieving a permission by ID.',
			scope: 'MODULE',
			moduleId: permissionsModule?.id,
			active: true
		},
		{
			key: 'permission.list',
			label: 'List Permissions',
			description: 'Allows listing permissions with pagination and filters.',
			scope: 'MODULE',
			moduleId: permissionsModule?.id,
			active: true
		},
		{
			key: 'module.get',
			label: 'Get Module',
			description: 'Allows retrieving a module by ID.',
			scope: 'MODULE',
			moduleId: coreModule?.id,
			active: true
		},
		{
			key: 'module.list',
			label: 'List Modules',
			description: 'Allows listing modules with pagination and filters.',
			scope: 'MODULE',
			moduleId: coreModule?.id,
			active: true
		},
		{
			key: 'task.create',
			label: 'Create Tasks',
			description: 'Allows creating tasks within an organization.',
			scope: 'MODULE',
			moduleId: tasksModule?.id,
			active: true
		},
		{
			key: 'task.list',
			label: 'List Tasks',
			description: 'Allows listing tasks within an organization.',
			scope: 'MODULE',
			moduleId: tasksModule?.id,
			active: true
		},
		{
			key: 'task.update',
			label: 'Update Tasks',
			description: 'Allows updating tasks within an organization.',
			scope: 'MODULE',
			moduleId: tasksModule?.id,
			active: true
		},
		{
			key: 'task.delete',
			label: 'Delete Tasks',
			description: 'Allows deleting tasks within an organization.',
			scope: 'MODULE',
			moduleId: tasksModule?.id,
			active: true
		},
		{
			key: 'task.get',
			label: 'Get Tasks',
			description: 'Allows retrieving tasks within an organization.',
			scope: 'MODULE',
			moduleId: tasksModule?.id,
			active: true
		},
		{
			key: 'audit.get',
			label: 'Get Audit Entry',
			description: 'Allows retrieving a single audit log entry.',
			scope: 'MODULE',
			moduleId: auditModule?.id,
			active: true
		},
		{
			key: 'audit.list',
			label: 'List Audit Entries',
			description:
				'Allows listing audit log entries with pagination and filters.',
			scope: 'MODULE',
			moduleId: auditModule?.id,
			active: true
		}
	]

	const createdPermissions: Permission[] = []
	for (const permissionData of permissionsData) {
		const permission: Permission = await prisma.permission.upsert({
			where: { key: permissionData.key },
			update: {
				label: permissionData.label,
				description: permissionData.description,
				scope: permissionData.scope,
				moduleId: permissionData.moduleId,
				active: permissionData.active,
				config: (permissionData.config as Prisma.InputJsonValue) || {}
			},
			create: {
				...permissionData,
				moduleId: permissionData.moduleId || null,
				config: (permissionData.config as Prisma.InputJsonValue) || {}
			}
		})
		createdPermissions.push(permission)
		console.log(
			`Permission created/updated: ${permission.label} (Key: ${permission.key})`
		)
	}

	// Helper function to find a permission by its key
	const byKey = (k: string): Permission => {
		const perm = createdPermissions.find(p => p.key === k)
		if (!perm) {
			throw new Error(`Seeding Error: Permission with key '${k}' not found.`)
		}
		return perm
	}

	// --- CREATE ROLES ---
	// Roles are per-organization: every tenant gets its own set of roles
	// provisioned from TENANT_ROLE_TEMPLATES (single source of truth shared
	// with OrganizationRepository.createWithOwnerBootstrap).
	console.log('\n--- Creating Roles ---')

	const tenantRoles: Record<string, Record<string, Role>> = {}
	for (const org of [tenantOrg1, tenantOrg2]) {
		tenantRoles[org.id] = {}
		for (const template of TENANT_ROLE_TEMPLATES) {
			const role = await prisma.role.upsert({
				where: {
					organizationId_name: {
						organizationId: org.id,
						name: template.name
					}
				},
				update: {
					label: template.label,
					description: template.description,
					active: true,
					deletedAt: null
				},
				create: {
					organizationId: org.id,
					name: template.name,
					label: template.label,
					description: template.description,
					active: true
				}
			})
			tenantRoles[org.id][template.name] = role
			await prisma.rolePermission.createMany({
				data: template.permissionKeys.map(key => ({
					roleId: role.id,
					permissionId: byKey(key).id
				})),
				skipDuplicates: true
			})
			console.log(
				`Role created for ${org.name}: ${role.name} (${template.permissionKeys.length} permissions)`
			)
		}
	}

	// --- APPLY PERMISSION CONFIG OVERRIDES (demonstrates config hierarchy) ---
	console.log('\n--- Applying Permission Config Overrides ---')

	// Demonstrate config hierarchy: Permission.config -> RolePermission.config
	// Each level can override the previous one using deepMerge in the application layer

	for (const org of [tenantOrg1, tenantOrg2]) {
		const roles = tenantRoles[org.id]
		const authLoginPermission = byKey('auth.login')

		// Admin: Longer sessions (12 hours) and multiple sessions allowed
		await prisma.rolePermission.updateMany({
			where: {
				roleId: roles.admin.id,
				permissionId: authLoginPermission.id
			},
			data: {
				config: {
					maxSessionTime: 43200, // 12 hours (admins work longer shifts)
					allowMultipleSessions: true // admins can use multiple devices
					// conditions (accessDays, accessTime) inherited from Permission.config
				} as Prisma.InputJsonValue
			}
		})

		// Editor: Standard work hours only (9-18) and weekdays only
		await prisma.rolePermission.updateMany({
			where: {
				roleId: roles.editor.id,
				permissionId: authLoginPermission.id
			},
			data: {
				config: {
					conditions: {
						accessDays: {
							enabled: true,
							values: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
						},
						accessTime: {
							enabled: true,
							options: {
								from: '09:00',
								to: '18:00'
							}
						}
					},
					maxSessionTime: 28800, // 8 hours (standard work day)
					allowMultipleSessions: false // editors use single device
				} as Prisma.InputJsonValue
			}
		})

		// Viewer: Geographic restriction example (only from EU timezones)
		await prisma.rolePermission.updateMany({
			where: {
				roleId: roles.viewer.id,
				permissionId: authLoginPermission.id
			},
			data: {
				config: {
					conditions: {
						timezones: {
							enabled: true, // Enable geographic restriction for viewers
							values: [
								'Europe/Madrid',
								'Europe/London',
								'Europe/Paris',
								'Europe/Berlin'
							]
							// Viewers can only login from European timezones
							// Client must send: X-Timezone header with valid IANA timezone
						}
						// accessDays and accessTime inherited from Permission.config
					}
					// maxSessionTime and allowMultipleSessions inherited from Permission.config
				} as Prisma.InputJsonValue
			}
		})

		console.log(`Permission config overrides applied for: ${org.name}`)
	}

	// --- CREATE USERS & MEMBERSHIPS ---
	console.log('\n--- Creating Users & Memberships ---')
	const password = await hash('@Password12@')

	for (const org of [tenantOrg1, tenantOrg2]) {
		const roles = tenantRoles[org.id]
		const orgSuffix = org.name.split(' ')[0].toLowerCase()

		// Admin (organization owner)
		const adminUser = await prisma.user.upsert({
			where: { email: `admin@${orgSuffix}.com` },
			update: { status: 'active' },
			create: {
				name: 'Org Admin',
				email: `admin@${orgSuffix}.com`,
				passwordHash: password,
				status: 'active',
				config:
					org.name === 'Tenant Organization 1'
						? {
								user: {
									preferences: {
										ui: {
											theme: 'dark',
											language: 'en',
											fontSize: 14,
											dateFormat: 'DD/MM/YYYY'
										},
										notifications: {
											email: true,
											push: true,
											desktop: false
										},
										dashboard: {
											layout: 'grid',
											widgets: ['analytics', 'users', 'activity']
										}
									}
								},
								admin: {
									limits: {
										maxStorageMB: 5000,
										maxUploadsPerDay: 100,
										maxApiCallsPerHour: 2000
									},
									features: {
										betaFeatures: true,
										exportData: true,
										apiAccess: true
									}
								}
							}
						: {}
			}
		})
		await prisma.membership.upsert({
			where: {
				userId_organizationId: {
					userId: adminUser.id,
					organizationId: org.id
				}
			},
			update: {
				roleId: roles.admin.id,
				status: 'active',
				isOwner: true
			},
			create: {
				userId: adminUser.id,
				organizationId: org.id,
				roleId: roles.admin.id,
				status: 'active',
				isOwner: true,
				joinedAt: new Date()
			}
		})
		console.log(
			`Admin user and membership created for ${org.name}: admin@${orgSuffix}.com (Role: ${roles.admin.name})`
		)

		// Editor
		const editorUser = await prisma.user.upsert({
			where: { email: `editor@${orgSuffix}.com` },
			update: { status: 'active' },
			create: {
				name: 'Org Editor',
				email: `editor@${orgSuffix}.com`,
				passwordHash: password,
				status: 'active',
				config:
					org.name === 'Tenant Organization 1'
						? {
								user: {
									preferences: {
										ui: {
											theme: 'light',
											language: 'es',
											fontSize: 16,
											dateFormat: 'MM/DD/YYYY'
										},
										notifications: {
											email: true,
											push: false,
											desktop: true
										},
										dashboard: {
											layout: 'list',
											widgets: ['tasks', 'calendar']
										}
									}
								},
								admin: {
									limits: {
										maxStorageMB: 1000,
										maxUploadsPerDay: 30,
										maxApiCallsPerHour: 500
									},
									features: {
										betaFeatures: false,
										exportData: true,
										apiAccess: false
									}
								}
							}
						: {}
			}
		})
		await prisma.membership.upsert({
			where: {
				userId_organizationId: {
					userId: editorUser.id,
					organizationId: org.id
				}
			},
			update: {
				roleId: roles.editor.id,
				status: 'active'
			},
			create: {
				userId: editorUser.id,
				organizationId: org.id,
				roleId: roles.editor.id,
				status: 'active',
				isOwner: false,
				joinedAt: new Date()
			}
		})
		console.log(
			`Editor user and membership created for ${org.name}: editor@${orgSuffix}.com (Role: ${roles.editor.name})`
		)

		// Viewer
		const viewerUser = await prisma.user.upsert({
			where: { email: `viewer@${orgSuffix}.com` },
			update: { status: 'active' },
			create: {
				name: 'Org Viewer',
				email: `viewer@${orgSuffix}.com`,
				passwordHash: password,
				status: 'active'
			}
		})
		await prisma.membership.upsert({
			where: {
				userId_organizationId: {
					userId: viewerUser.id,
					organizationId: org.id
				}
			},
			update: {
				roleId: roles.viewer.id,
				status: 'active'
			},
			create: {
				userId: viewerUser.id,
				organizationId: org.id,
				roleId: roles.viewer.id,
				status: 'active',
				isOwner: false,
				joinedAt: new Date()
			}
		})
		console.log(
			`Viewer user and membership created for ${org.name}: viewer@${orgSuffix}.com (Role: ${roles.viewer.name})`
		)
	}

	console.log('Database seeding completed. ✅')
}

;(async () =>
	await main()
		.catch(async (e: Error) => {
			console.error(e)
			process.exit(1)
		})
		.finally(async () => {
			await prisma.$disconnect()
		}))()
