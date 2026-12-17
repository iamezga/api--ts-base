import { Request, Response } from 'express'
import type { Express } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EmailTemplateRegistry } from '@/types/services'
import {
	initDevEmailTemplateRoutes,
	listEmailTemplatesHandler,
	previewEmailTemplateHandler
} from './devEmailTemplates'

const mockGetContainer = vi.fn()
let mockEnv = 'development'

vi.mock('@/core/dependencyContainer', () => ({
	getContainer: () => mockGetContainer()
}))

vi.mock('@/services/config', () => ({
	config: {
		get: (key: string) => (key === 'env' ? mockEnv : undefined)
	}
}))

const makeRegistry = (): EmailTemplateRegistry =>
	({
		getAll: vi.fn().mockReturnValue([
			{
				id: 'welcome-email',
				name: 'Welcome Email',
				category: 'onboarding',
				subject: 'Welcome {{firstName}}',
				html: '<p>Hi {{firstName}}</p>',
				requiredVariables: ['firstName'],
				optionalVariables: ['appName']
			}
		]),
		render: vi.fn().mockReturnValue({
			subject: 'Welcome Ana',
			html: '<p>Hi Ana</p>',
			text: 'Hi Ana',
			templateId: 'welcome-email',
			renderedAt: new Date()
		})
	}) as unknown as EmailTemplateRegistry

const makeRes = () => {
	const res = {
		status: vi.fn().mockReturnThis(),
		json: vi.fn().mockReturnThis()
	}
	return res as unknown as Response & {
		status: ReturnType<typeof vi.fn>
		json: ReturnType<typeof vi.fn>
	}
}

const makeReq = (
	params: Record<string, string | string[]> = {},
	query: Record<string, unknown> = {}
) =>
	({
		params,
		query
	}) as unknown as Request

describe('devEmailTemplates handlers', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mockEnv = 'development'
		mockGetContainer.mockReturnValue({
			services: { emailService: { getTemplateRegistry: makeRegistry } }
		})
	})

	it('lists registered templates with their variable contracts', () => {
		const res = makeRes()
		listEmailTemplatesHandler(makeReq(), res)

		expect(res.status).toHaveBeenCalledWith(200)
		expect(res.json).toHaveBeenCalledWith({
			templates: [
				expect.objectContaining({
					id: 'welcome-email',
					requiredVariables: ['firstName']
				})
			]
		})
	})

	it('renders a template with JSON data from the query param', () => {
		const res = makeRes()
		previewEmailTemplateHandler(
			makeReq({ id: 'welcome-email' }, { data: '{"firstName":"Ana"}' }),
			res
		)

		expect(res.status).toHaveBeenCalledWith(200)
		expect(res.json).toHaveBeenCalledWith({
			data: expect.objectContaining({ subject: 'Welcome Ana' })
		})
	})

	it('renders with empty data when the query param is absent', () => {
		const res = makeRes()
		previewEmailTemplateHandler(makeReq({ id: 'welcome-email' }), res)

		expect(res.status).toHaveBeenCalledWith(200)
	})

	it('throws BadRequestError for malformed JSON data', () => {
		expect(() =>
			previewEmailTemplateHandler(
				makeReq({ id: 'welcome-email' }, { data: '{invalid' }),
				makeRes()
			)
		).toThrow('Invalid JSON')
	})

	it('uses the first id when params.id is an array', () => {
		const res = makeRes()
		previewEmailTemplateHandler(
			makeReq({ id: ['welcome-email', 'other'] }),
			res
		)

		expect(res.status).toHaveBeenCalledWith(200)
	})

	it('throws BadRequestError when data is repeated in the query string', () => {
		expect(() =>
			previewEmailTemplateHandler(
				makeReq(
					{ id: 'welcome-email' },
					{ data: ['{"firstName":"Ana"}', '{"firstName":"Bob"}'] }
				),
				makeRes()
			)
		).toThrow('`data` must be a single JSON string')
	})

	it('throws BadRequestError when data is not a JSON object', () => {
		expect(() =>
			previewEmailTemplateHandler(
				makeReq({ id: 'welcome-email' }, { data: '[1,2]' }),
				makeRes()
			)
		).toThrow('JSON object')
	})

	it('propagates NotFoundError for unknown template ids', () => {
		mockGetContainer.mockReturnValue({
			services: {
				emailService: {
					getTemplateRegistry: () => ({
						render: vi.fn().mockImplementation(() => {
							throw new Error('Email template not found: nope')
						})
					})
				}
			}
		})
		expect(() =>
			previewEmailTemplateHandler(makeReq({ id: 'nope' }), makeRes())
		).toThrow('not found')
	})
})

describe('initDevEmailTemplateRoutes', () => {
	const makeApp = () => {
		const routes: string[] = []
		return {
			routes,
			app: {
				get: vi.fn((path: string) => routes.push(path))
			} as unknown as Express
		}
	}

	it('mounts routes outside production', () => {
		mockEnv = 'development'
		const { app, routes } = makeApp()
		initDevEmailTemplateRoutes(app)
		expect(routes).toEqual(['/dev/email-templates', '/dev/email-templates/:id'])
	})

	it('does not mount routes in production', () => {
		mockEnv = 'production'
		const { app, routes } = makeApp()
		initDevEmailTemplateRoutes(app)
		expect(routes).toEqual([])
	})
})
