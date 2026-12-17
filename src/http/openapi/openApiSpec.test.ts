import { describe, expect, it } from 'vitest'
import {
	ApiOperation,
	buildOpenApiDocument,
	buildOperation
} from './openApiSpec'

interface JsonSchema {
	type?: string
	properties?: Record<string, JsonSchema>
	required?: string[]
	[key: string]: unknown
}

interface SpecOperation {
	summary?: string
	security?: unknown[]
	parameters?: {
		name: string
		in: string
		required: boolean
		schema: JsonSchema
	}[]
	requestBody?: {
		content: { 'application/json': { schema: JsonSchema } }
	}
}

interface OpenApiSpec {
	openapi: string
	info: { title: string }
	servers: { url: string }[]
	paths: Record<string, Record<string, SpecOperation>>
	components: {
		securitySchemes: Record<string, Record<string, unknown>>
		schemas: Record<string, JsonSchema>
	}
}

const spec = buildOpenApiDocument() as unknown as OpenApiSpec
const bodySchemaOf = (operation: SpecOperation): JsonSchema => {
	const body = operation.requestBody
	if (!body) throw new Error('Operation has no request body')
	return body.content['application/json'].schema
}

describe('buildOpenApiDocument', () => {
	it('declares OpenAPI 3.1 and the v1 server', () => {
		expect(spec.openapi).toBe('3.1.0')
		expect(spec.servers[0].url).toBe('/api/v1')
	})

	it('documents the login endpoint with a body inferred from rules', () => {
		const login = spec.paths['/auth/login'].post
		const properties = bodySchemaOf(login).properties ?? {}
		expect(properties.email).toMatchObject({
			type: 'string',
			format: 'email'
		})
		expect(properties.password).toMatchObject({
			type: 'string',
			writeOnly: true
		})
		expect(login.security).toEqual([])
	})

	it('documents private endpoints with bearer security and path params', () => {
		const getUser = spec.paths['/private/user/{id}'].get
		expect(getUser.security).toEqual([{ bearerAuth: [] }])
		const idParam = getUser.parameters?.find(p => p.name === 'id')
		expect(idParam).toMatchObject({ in: 'path', required: true })
	})

	it('exposes list filters as query parameters', () => {
		const listUsers = spec.paths['/private/user'].get
		const names = listUsers.parameters?.map(p => p.name) ?? []
		expect(names).toEqual(
			expect.arrayContaining(['page', 'limit', 'sortBy', 'sortOrder', 'email'])
		)
	})

	it('excludes path params from PATCH bodies', () => {
		const updateUser = spec.paths['/private/user/{id}'].patch
		const properties = bodySchemaOf(updateUser).properties ?? {}
		expect(properties).not.toHaveProperty('id')
		expect(properties).toHaveProperty('name')
	})

	it('defines the bearerAuth security scheme', () => {
		expect(spec.components.securitySchemes.bearerAuth).toMatchObject({
			type: 'http',
			scheme: 'bearer',
			bearerFormat: 'JWT'
		})
	})

	it('filters operations by API version', () => {
		const operations: ApiOperation[] = [
			{
				method: 'get',
				path: '/v1-only',
				summary: 'V1 only',
				tags: ['test'],
				useCaseId: 'auth.me',
				authenticated: true,
				versions: ['v1']
			},
			{
				method: 'get',
				path: '/every-version',
				summary: 'All versions',
				tags: ['test'],
				useCaseId: 'auth.me',
				authenticated: true
			}
		]

		const v1Doc = buildOpenApiDocument(
			'v1',
			operations
		) as unknown as OpenApiSpec
		expect(v1Doc.paths['/v1-only'].get).toBeDefined()
		expect(v1Doc.paths['/every-version'].get).toBeDefined()

		const v2Doc = buildOpenApiDocument(
			'v2',
			operations
		) as unknown as OpenApiSpec
		expect(v2Doc.paths['/v1-only']).toBeUndefined()
		expect(v2Doc.paths['/every-version'].get).toBeDefined()
		expect(v2Doc.servers[0].url).toBe('/api/v2')
	})

	it('documents all permission routes as authenticated', () => {
		for (const [path, methods] of [
			['/private/permission', ['get']],
			['/private/permission/{id}', ['get']]
		] as const) {
			for (const method of methods) {
				expect(spec.paths[path][method].security).toEqual([{ bearerAuth: [] }])
			}
		}
	})
})

describe('buildOperation', () => {
	it('falls back to a plain string schema for path params missing from rules', () => {
		const operation = buildOperation({
			method: 'get',
			path: '/auth/login/:missingParam',
			summary: 'Test operation',
			tags: ['test'],
			useCaseId: 'auth.login'
		})

		const parameters = operation.parameters as {
			name: string
			schema: JsonSchema
		}[]
		const param = parameters.find(p => p.name === 'missingParam')
		expect(param?.schema).toEqual({ type: 'string' })
	})

	it('infers the path param schema from the use case data rules', () => {
		const operation = buildOperation({
			method: 'get',
			path: '/audit/:page',
			summary: 'Test operation',
			tags: ['test'],
			useCaseId: 'audit.list'
		})

		const parameters = operation.parameters as {
			name: string
			schema: JsonSchema
		}[]
		const param = parameters.find(p => p.name === 'page')
		expect(param?.schema).toMatchObject({ type: 'integer' })
	})
})
