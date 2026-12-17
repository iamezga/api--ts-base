import { vi } from 'vitest'
// Mock all dependencies before importing the middleware
vi.mock('@/services/validationService', () => ({
	validator: { validate: vi.fn() }
}))
vi.mock('@/services/logger', () => ({
	info: vi.fn(),
	debug: vi.fn(),
	error: vi.fn(),
	warn: vi.fn()
}))
vi.mock('@/core/dependencyContainer', () => ({
	getContainer: vi.fn(() => ({}))
}))

import { BadRequestError, UnauthorizedError } from '@/errors'
import { UseCaseDescriptor } from '@/core/registry'
import { validator } from '@/services/validationService'
import { JobInterface } from '@/types/job/JobInterface'
import { NextFunction, Request, Response } from 'express'
import { validationMiddleware } from './validationMiddleware'

describe('validationMiddleware', () => {
	type JobMock = {
		getUser: ReturnType<typeof vi.fn>
		getAttempts: ReturnType<typeof vi.fn>
		getData: ReturnType<typeof vi.fn>
		getRecaptchaResponse: ReturnType<typeof vi.fn>
		getMeta: ReturnType<typeof vi.fn>
		setData: ReturnType<typeof vi.fn>
	}
	type UseCaseRulesShape = {
		user?: Record<string, unknown>
		attempts?: Record<string, unknown>
		data?: Record<string, unknown>
		recaptchaResponse?: Record<string, unknown>
	}
	type MutableRules = Record<string, UseCaseRulesShape>
	type ResponseLocalsWithJob = Response['locals'] & { job?: JobInterface }

	let mockReq: Partial<Request>
	let mockRes: Partial<Response>
	let mockNext: ReturnType<typeof vi.fn>
	let mockJob: JobMock
	let rulesMock: MutableRules
	let validateMock: ReturnType<typeof vi.fn>

	const getDescriptor = (name = 'testRule'): UseCaseDescriptor =>
		({
			id: 'test.test',
			handler: class {},
			rules: rulesMock[name] ?? { data: {} }
		}) as unknown as UseCaseDescriptor

	beforeEach(() => {
		vi.clearAllMocks()
		vi.resetModules()
		rulesMock = {}
		validateMock = validator.validate as unknown as ReturnType<typeof vi.fn>

		mockJob = {
			getUser: vi.fn().mockReturnValue({ id: 'user1' }),
			getAttempts: vi.fn().mockReturnValue(1),
			getData: vi.fn().mockReturnValue({ foo: 'bar' }),
			getRecaptchaResponse: vi.fn().mockReturnValue('token'),
			getMeta: vi.fn().mockReturnValue({}),
			setData: vi.fn()
		}

		mockReq = {}
		mockRes = { locals: {} as ResponseLocalsWithJob } as Partial<Response>
		mockNext = vi.fn()
	})

	it('should error if job is missing', async () => {
		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)
		expect(mockNext).toHaveBeenCalledWith(expect.any(Error))
		expect(mockNext.mock.calls[0][0].message).toContain(
			'ValidationMiddleware: `jobMiddleware` must be run before `validationMiddleware`.'
		)
	})

	it('should validate data against an empty schema when rules have no fields', async () => {
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValue([])
		const middleware = validationMiddleware(getDescriptor('missingRule'))
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)
		expect(validateMock).toHaveBeenCalledWith(
			{ foo: 'bar' },
			{},
			expect.anything()
		)
		expect(mockNext).toHaveBeenCalledWith()
	})

	it('should throw UnauthorizedError if user validation fails', async () => {
		rulesMock.testRule = { user: { id: 'string' } }
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValueOnce([{ type: 'error' }])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith(expect.any(UnauthorizedError))
	})

	it('should throw BadRequestError if attempts validation fails', async () => {
		rulesMock.testRule = { attempts: { attempts: 'number' } }
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValueOnce([{ type: 'error' }])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError))
		expect(mockNext.mock.calls[0][0].message).toContain(
			'Attempts Validation failed'
		)
	})

	it('should throw BadRequestError if data validation fails', async () => {
		rulesMock.testRule = { data: { foo: 'string' } }
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValueOnce([{ type: 'error' }])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError))
		expect(mockNext.mock.calls[0][0].message).toContain(
			'Data Validation failed'
		)
	})

	it('should throw BadRequestError if recaptcha validation fails', async () => {
		rulesMock.testRule = {
			recaptchaResponse: { recaptchaResponse: 'string' }
		}
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValueOnce([{ type: 'error' }])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError))
		expect(mockNext.mock.calls[0][0].message).toContain(
			'Recaptcha Validation failed'
		)
	})

	it('should call next with no error if all validations pass', async () => {
		rulesMock.testRule = {
			user: {},
			attempts: {},
			data: {},
			recaptchaResponse: {}
		}
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValue([])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith()
	})

	it('should throw UnauthorizedError if getUser() returns undefined and user validation fails', async () => {
		rulesMock.testRule = { user: {} }
		mockJob.getUser.mockReturnValue(undefined)
		mockJob.getMeta.mockReturnValue({})
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValueOnce([{}])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith(expect.any(UnauthorizedError))
		expect(mockNext.mock.calls[0][0].message).toBe('User Validation failed.')
	})

	it('should throw BadRequestError if recaptchaResponse validation fails', async () => {
		rulesMock.testRule = { recaptchaResponse: {} }
		mockJob.getRecaptchaResponse.mockReturnValue('invalid-token')
		mockJob.getMeta.mockReturnValue({})
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValueOnce([{}])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError))
		expect(mockNext.mock.calls[0][0].message).toBe(
			'Recaptcha Validation failed.'
		)
	})

	it('should throw BadRequestError if recaptchaResponse validation fails (getRecaptchaResponse return undefined)', async () => {
		rulesMock.testRule = { recaptchaResponse: {} }
		mockJob.getRecaptchaResponse.mockReturnValue(undefined)
		mockJob.getMeta.mockReturnValue({})
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValueOnce([{}])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError))
		expect(mockNext.mock.calls[0][0].message).toBe(
			'Recaptcha Validation failed.'
		)
	})

	it('should skip recaptcha validation if rule not present', async () => {
		rulesMock.testRule = { user: {} } // no recaptchaResponse
		;(mockRes.locals as ResponseLocalsWithJob).job =
			mockJob as unknown as JobInterface
		validateMock.mockResolvedValue([])

		const middleware = validationMiddleware(getDescriptor())
		await middleware(
			mockReq as Request,
			mockRes as Response,
			mockNext as NextFunction
		)

		expect(validator.validate).toHaveBeenCalledTimes(1)
		expect(mockNext).toHaveBeenCalledWith()
	})
})
