import { NextFunction, Request, Response } from 'express'
import { vi } from 'vitest'
import { UnauthorizedError } from '../../errors'
import { requestPayloadMiddleware } from './requestPayloadMiddleware'

describe('requestPayloadMiddleware', () => {
	let req: Partial<Request>
	let res: Partial<Response>
	let next: ReturnType<typeof vi.fn>
	let job: {
		setData: ReturnType<typeof vi.fn>
		setRecaptchaResponse: ReturnType<typeof vi.fn>
	}

	beforeEach(() => {
		req = {
			params: { id: '123' },
			query: { q: 'test' },
			body: { name: 'John' },
			files: { file: 'fileData' }
		} as unknown as Partial<Request>
		job = {
			setData: vi.fn(),
			setRecaptchaResponse: vi.fn()
		}
		res = {
			locals: { job: job as unknown as Response['locals']['job'] }
		} as unknown as Partial<Response>
		next = vi.fn()
	})

	it('should consolidate params, query, body, and files into job.setData', () => {
		requestPayloadMiddleware()(
			req as Request,
			res as Response,
			next as NextFunction
		)
		expect(job.setData).toHaveBeenCalledWith({
			id: '123',
			q: 'test',
			name: 'John',
			files: { file: 'fileData' }
		})
		expect(job.setRecaptchaResponse).toHaveBeenCalledWith('')
		expect(next).toHaveBeenCalled()
	})

	it('should extract g-recaptcha-response and call setRecaptchaResponse', () => {
		req.body = { ...req.body, 'g-recaptcha-response': 'recaptcha-token' }
		requestPayloadMiddleware()(
			req as Request,
			res as Response,
			next as NextFunction
		)
		expect(job.setRecaptchaResponse).toHaveBeenCalledWith('recaptcha-token')
		expect(job.setData).toHaveBeenCalledWith({
			id: '123',
			q: 'test',
			name: 'John',
			files: { file: 'fileData' }
		})
	})

	it('should throw UnauthorizedError if job is missing', () => {
		res.locals = {} as unknown as Response['locals']
		expect(() =>
			requestPayloadMiddleware()(
				req as Request,
				res as Response,
				next as NextFunction
			)
		).toThrow(UnauthorizedError)
	})

	it('should respect input config to include only specific sources', () => {
		requestPayloadMiddleware({
			params: true,
			query: false,
			body: false,
			files: false
		})(req as Request, res as Response, next as NextFunction)
		expect(job.setData).toHaveBeenCalledWith({ id: '123' })
	})
})
