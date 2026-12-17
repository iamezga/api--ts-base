import { StableUseCaseId } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { config } from '@/services/config'
import { ValidationSchema } from 'fastest-validator'
import {
	ruleToJsonSchema,
	validationSchemaToJsonSchema,
	validationSchemaToParameters
} from './fastestValidatorToOpenApi'

/**
 * @file openApiSpec.ts
 * @description Builds the OpenAPI 3.1 document served at `/api/v1/openapi.json`
 * and consumed by the Scalar API reference at `/docs`.
 *
 * Request/response payload schemas are NOT duplicated here: each operation
 * references a stable use-case ID and the descriptor's `data` validation schema
 * is converted to JSON Schema at runtime via `fastestValidatorToOpenApi`.
 * When a use case rule changes, the documentation updates automatically.
 */

type HttpMethod = 'get' | 'post' | 'patch' | 'delete'

export interface ApiOperation {
	method: HttpMethod
	/** Path relative to the `/api/v1` server (Express `:param` syntax). */
	path: string
	summary: string
	description?: string
	tags: string[]
	/** Stable semantic use-case ID used to infer the payload schema. */
	useCaseId: StableUseCaseId
	/** Whether the endpoint requires a Bearer JWT (private routes). */
	authenticated?: boolean
	/** Set to 'none' for non-GET endpoints that don't read a JSON body. */
	requestBody?: 'json' | 'none'
	/** API versions this operation is exposed in. Defaults to all versions. */
	versions?: string[]
}

export const OPERATIONS: ApiOperation[] = [
	// Auth (public)
	{
		method: 'post',
		path: '/auth/login',
		summary: 'Login',
		description:
			'Authenticates a user by email and password, creates a session, returns a short-lived JWT access token and sets an httpOnly refresh-token cookie.',
		tags: ['Auth'],
		useCaseId: 'auth.login'
	},
	{
		method: 'post',
		path: '/auth/refresh',
		summary: 'Refresh access token',
		description:
			'Exchanges the httpOnly `refresh_token` cookie for a new access JWT and rotates the refresh token. Reuse of a stale token revokes the session.',
		tags: ['Auth'],
		useCaseId: 'auth.refresh',
		requestBody: 'none'
	},
	{
		method: 'post',
		path: '/auth/password-recovery/request',
		summary: 'Request password recovery',
		description: 'Sends a password recovery token to the user email.',
		tags: ['Auth'],
		useCaseId: 'auth.password.recovery.request'
	},
	{
		method: 'post',
		path: '/auth/password-recovery/verify',
		summary: 'Verify password recovery token',
		description: 'Validates a password recovery token.',
		tags: ['Auth'],
		useCaseId: 'auth.password.recovery.verify'
	},
	{
		method: 'post',
		path: '/auth/password-recovery/reset',
		summary: 'Reset password',
		description: 'Resets the user password using a recovery token.',
		tags: ['Auth'],
		useCaseId: 'auth.password.reset'
	},

	// Auth (private)
	{
		method: 'get',
		path: '/private/auth/me',
		summary: 'Get current user',
		description:
			'Returns the authenticated user profile and active membership.',
		tags: ['Auth'],
		useCaseId: 'auth.me',
		authenticated: true
	},
	{
		method: 'post',
		path: '/private/auth/logout',
		summary: 'Logout',
		description: 'Invalidates the current session.',
		tags: ['Auth'],
		useCaseId: 'auth.logout',
		authenticated: true,
		requestBody: 'none'
	},
	{
		method: 'post',
		path: '/private/auth/password/change',
		summary: 'Change password',
		description:
			'Changes the authenticated user password and revokes all user sessions.',
		tags: ['Auth'],
		useCaseId: 'auth.password.change',
		authenticated: true
	},
	{
		method: 'patch',
		path: '/private/auth/profile',
		summary: 'Update own profile',
		description:
			'Updates the authenticated user profile fields (name, surname, config). Self-service: no permission or tenant scope required.',
		tags: ['Auth'],
		useCaseId: 'auth.profile.update',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/auth/sessions',
		summary: 'List sessions',
		description: 'Lists the authenticated user sessions.',
		tags: ['Auth'],
		useCaseId: 'auth.session.list',
		authenticated: true,
		requestBody: 'none'
	},
	{
		method: 'post',
		path: '/private/auth/sessions/revoke',
		summary: 'Revoke session',
		description: 'Revokes one session owned by the authenticated user.',
		tags: ['Auth'],
		useCaseId: 'auth.session.revoke',
		authenticated: true
	},
	{
		method: 'post',
		path: '/private/auth/sessions/revoke-others',
		summary: 'Revoke other sessions',
		description:
			'Revokes all sessions owned by the authenticated user except the current session.',
		tags: ['Auth'],
		useCaseId: 'auth.session.revoke.others',
		authenticated: true,
		requestBody: 'none'
	},

	// Users
	{
		method: 'get',
		path: '/private/user',
		summary: 'List users',
		description: 'Returns a paginated list of users.',
		tags: ['Users'],
		useCaseId: 'user.list',
		authenticated: true
	},
	{
		method: 'post',
		path: '/private/user',
		summary: 'Create user',
		description: 'Creates a new user.',
		tags: ['Users'],
		useCaseId: 'user.create',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/user/:id',
		summary: 'Get user',
		description: 'Returns a user by ID.',
		tags: ['Users'],
		useCaseId: 'user.get',
		authenticated: true
	},
	{
		method: 'patch',
		path: '/private/user/:id',
		summary: 'Update user',
		description: 'Updates a user by ID.',
		tags: ['Users'],
		useCaseId: 'user.update',
		authenticated: true
	},
	{
		method: 'delete',
		path: '/private/user/:id',
		summary: 'Delete user',
		description: 'Deletes a user by ID.',
		tags: ['Users'],
		useCaseId: 'user.delete',
		authenticated: true,
		requestBody: 'none'
	},

	// Memberships
	{
		method: 'get',
		path: '/private/membership',
		summary: 'List memberships',
		description: 'Returns a paginated list of memberships.',
		tags: ['Memberships'],
		useCaseId: 'membership.list',
		authenticated: true
	},
	{
		method: 'post',
		path: '/private/membership',
		summary: 'Create membership',
		description: 'Connects a user to an organization with a specific role.',
		tags: ['Memberships'],
		useCaseId: 'membership.create',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/membership/select/:id',
		summary: 'Select membership',
		description: 'Sets the active membership for the current session.',
		tags: ['Memberships'],
		useCaseId: 'membership.select',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/membership/:id',
		summary: 'Get membership',
		description: 'Returns a membership by ID.',
		tags: ['Memberships'],
		useCaseId: 'membership.get',
		authenticated: true
	},
	{
		method: 'patch',
		path: '/private/membership/:id',
		summary: 'Update membership',
		description:
			'Updates a membership and protects the final organization owner.',
		tags: ['Memberships'],
		useCaseId: 'membership.update',
		authenticated: true
	},

	// Modules
	{
		method: 'get',
		path: '/private/module',
		summary: 'List modules',
		description: 'Returns a paginated list of modules.',
		tags: ['Modules'],
		useCaseId: 'module.list',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/module/:id',
		summary: 'Get module',
		description: 'Returns a module by ID.',
		tags: ['Modules'],
		useCaseId: 'module.get',
		authenticated: true
	},

	// Tasks
	{
		method: 'get',
		path: '/private/task',
		summary: 'List tasks',
		description:
			'Returns a paginated list of tasks for the active organization.',
		tags: ['Tasks'],
		useCaseId: 'task.list',
		authenticated: true
	},
	{
		method: 'post',
		path: '/private/task',
		summary: 'Create task',
		description: 'Creates a task in the active organization.',
		tags: ['Tasks'],
		useCaseId: 'task.create',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/task/:id',
		summary: 'Get task',
		description: 'Returns a task by ID for the active organization.',
		tags: ['Tasks'],
		useCaseId: 'task.get',
		authenticated: true,
		requestBody: 'none'
	},
	{
		method: 'patch',
		path: '/private/task/:id',
		summary: 'Update task',
		description: 'Updates a task in the active organization.',
		tags: ['Tasks'],
		useCaseId: 'task.update',
		authenticated: true
	},
	{
		method: 'delete',
		path: '/private/task/:id',
		summary: 'Delete task',
		description: 'Soft-deletes a task in the active organization.',
		tags: ['Tasks'],
		useCaseId: 'task.delete',
		authenticated: true,
		requestBody: 'none'
	},

	// Organizations
	{
		method: 'get',
		path: '/private/organization',
		summary: 'List organizations',
		description: 'Returns a paginated list of organizations.',
		tags: ['Organizations'],
		useCaseId: 'organization.list',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/organization/mine',
		summary: 'List my organizations',
		description:
			'Returns every organization the authenticated user belongs to. Self-service: no permission or tenant scope required.',
		tags: ['Organizations'],
		useCaseId: 'organization.mine',
		authenticated: true,
		requestBody: 'none'
	},
	{
		method: 'post',
		path: '/private/organization',
		summary: 'Create organization',
		description: 'Creates a new organization for the authenticated user.',
		tags: ['Organizations'],
		useCaseId: 'organization.create',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/organization/:id',
		summary: 'Get organization',
		description: 'Returns an organization by ID.',
		tags: ['Organizations'],
		useCaseId: 'organization.get',
		authenticated: true
	},
	{
		method: 'patch',
		path: '/private/organization/:id',
		summary: 'Update organization',
		description: 'Updates an organization by ID.',
		tags: ['Organizations'],
		useCaseId: 'organization.update',
		authenticated: true
	},

	// Roles
	{
		method: 'get',
		path: '/private/role',
		summary: 'List roles',
		description: 'Returns a paginated list of roles.',
		tags: ['Roles'],
		useCaseId: 'role.list',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/role/:id',
		summary: 'Get role',
		description: 'Returns a role by ID.',
		tags: ['Roles'],
		useCaseId: 'role.get',
		authenticated: true
	},

	// Permissions
	{
		method: 'get',
		path: '/private/permission',
		summary: 'List permissions',
		tags: ['Permissions'],
		useCaseId: 'permission.list',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/permission/:id',
		summary: 'Get permission',
		tags: ['Permissions'],
		useCaseId: 'permission.get',
		authenticated: true
	},

	// Audit
	{
		method: 'get',
		path: '/private/audit',
		summary: 'List audit events',
		description: 'Returns a filtered, paginated list of audit events.',
		tags: ['Audit'],
		useCaseId: 'audit.list',
		authenticated: true
	},
	{
		method: 'get',
		path: '/private/audit/:id',
		summary: 'Get audit event',
		description: 'Returns an audit event by ID.',
		tags: ['Audit'],
		useCaseId: 'audit.get',
		authenticated: true
	}
]

type JsonSchema = Record<string, unknown>

const API_RESPONSE_SCHEMA: JsonSchema = {
	type: 'object',
	properties: {
		jobId: { type: 'string' },
		data: {},
		metadata: {
			type: 'object',
			properties: {
				attempts: { type: 'integer' },
				message: { type: 'string' }
			}
		}
	},
	required: ['jobId', 'data', 'metadata']
}

const API_ERROR_SCHEMA: JsonSchema = {
	type: 'object',
	properties: {
		status: { type: 'string', example: 'error' },
		code: { type: 'integer', example: 400 },
		name: { type: 'string' },
		message: { type: 'string' },
		errorId: { type: 'string' },
		errors: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					field: { type: 'string' },
					message: { type: 'string' },
					type: { type: 'string' }
				}
			}
		}
	}
}

const errorResponse = (_code: number, description: string) => ({
	description,
	content: {
		'application/json': {
			schema: { $ref: '#/components/schemas/ApiError' }
		}
	}
})

const extractPathParams = (path: string): string[] =>
	[...path.matchAll(/:([A-Za-z_]\w*)/g)].map(match => match[1])

const toOpenApiPath = (path: string): string =>
	path.replace(/:([A-Za-z_]\w*)/g, '{$1}')

const pickDataFields = (
	dataSchema: ValidationSchema,
	excluded: string[]
): ValidationSchema => {
	return Object.fromEntries(
		Object.entries(dataSchema).filter(
			([field]) => !field.startsWith('$$') && !excluded.includes(field)
		)
	)
}

export const buildOperation = (
	operation: ApiOperation
): Record<string, unknown> => {
	const pathParams = extractPathParams(operation.path)
	const descriptor = applicationRegistry.getUseCase(operation.useCaseId)
	const dataSchema = descriptor.rules.data

	const parameters: Record<string, unknown>[] = pathParams.map(name => {
		const rule = dataSchema[name]
		return {
			name,
			in: 'path',
			required: true,
			schema: rule ? ruleToJsonSchema(rule) : { type: 'string' }
		}
	})

	const hasBody = operation.method !== 'get' && operation.requestBody !== 'none'
	const payloadSchema = pickDataFields(dataSchema, pathParams)

	if (!hasBody) {
		parameters.push(...validationSchemaToParameters(payloadSchema, 'query'))
	}

	const responses: Record<string, unknown> = {
		'200': {
			description: 'Successful response',
			content: {
				'application/json': {
					schema: { $ref: '#/components/schemas/ApiResponse' }
				}
			}
		},
		'400': errorResponse(400, 'Validation error')
	}
	if (operation.authenticated) {
		responses['401'] = errorResponse(401, 'Authentication failed')
		responses['403'] = errorResponse(403, 'Insufficient permissions')
	}

	const spec: Record<string, unknown> = {
		summary: operation.summary,
		tags: operation.tags,
		security: operation.authenticated ? [{ bearerAuth: [] }] : [],
		responses
	}
	if (operation.description) spec.description = operation.description
	if (parameters.length) spec.parameters = parameters
	if (hasBody) {
		const { schema } = validationSchemaToJsonSchema(payloadSchema)
		spec.requestBody = {
			required: true,
			content: { 'application/json': { schema } }
		}
	}

	return spec
}

/**
 * Builds the OpenAPI document for the given API version. Paths are relative
 * to the `/api/{version}` server.
 */
export const buildOpenApiDocument = (
	version: string = 'v1',
	operations: ApiOperation[] = OPERATIONS
): Record<string, unknown> => {
	const paths: Record<string, Record<string, unknown>> = {}

	for (const operation of operations) {
		if (operation.versions && !operation.versions.includes(version)) continue
		const path = toOpenApiPath(operation.path)
		paths[path] = paths[path] ?? {}
		paths[path][operation.method] = buildOperation(operation)
	}

	return {
		openapi: '3.1.0',
		info: {
			title: `${config.get('appName')} API`,
			version: '1.0.0',
			description:
				'API documentation generated from the use case validation rules. ' +
				'Only available outside production.'
		},
		servers: [{ url: `/api/${version}`, description: `API ${version}` }],
		paths,
		components: {
			securitySchemes: {
				bearerAuth: {
					type: 'http',
					scheme: 'bearer',
					bearerFormat: 'JWT',
					description:
						'JWT obtained from POST /auth/login. Send as `Authorization: Bearer <token>`.'
				}
			},
			schemas: {
				ApiResponse: API_RESPONSE_SCHEMA,
				ApiError: API_ERROR_SCHEMA
			}
		}
	}
}
