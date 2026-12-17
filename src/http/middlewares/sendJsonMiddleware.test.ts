import { vi } from 'vitest'
import { NextFunction, Request, Response } from 'express'
import { JobInterface } from '../../types/job/JobInterface'
import { UseCaseResponseInterface } from '../../types/useCase/UseCaseResponseInterface'
import { sendJsonMiddleware } from './sendJsonMiddleware'

describe('sendJsonMiddleware', () => {
	let mockReq: Partial<Request>
	let mockRes: Partial<Response>
	let mockNext: NextFunction
	let mockJob: JobInterface
	let mockUseCaseResponse: UseCaseResponseInterface

	beforeEach(() => {
		mockJob = {
			getId: vi.fn().mockReturnValue('job-123'),
			getPublicUser: vi
				.fn()
				.mockReturnValue({ id: 'user-456', name: 'Test User' })
		} as unknown as JobInterface

		mockUseCaseResponse = {
			data: { foo: 'bar' },
			metadata: { total: 1 }
		}

		mockReq = {}
		mockRes = {
			locals: {
				job: mockJob,
				useCaseResponse: mockUseCaseResponse
			},
			status: vi.fn().mockReturnThis(),
			json: vi.fn()
		}
		mockNext = vi.fn()
	})

	it('should send a 200 JSON response with job and useCaseResponse data', () => {
		sendJsonMiddleware(mockReq as Request, mockRes as Response, mockNext)

		expect(mockRes.status).toHaveBeenCalledWith(200)
		expect(mockRes.json).toHaveBeenCalledWith({
			jobId: 'job-123',
			data: { foo: 'bar' },
			metadata: { total: 1 }
		})
	})

	it('should set response cookies declared by the use case', () => {
		const cookie = vi.fn()
		mockRes.cookie = cookie
		mockRes.locals = {
			job: mockJob,
			useCaseResponse: {
				data: { ok: true },
				cookies: [
					{
						name: 'refresh_token',
						value: 'sess.tok',
						options: { httpOnly: true, path: '/api/v1/auth' }
					}
				]
			}
		}

		sendJsonMiddleware(mockReq as Request, mockRes as Response, mockNext)

		expect(cookie).toHaveBeenCalledWith('refresh_token', 'sess.tok', {
			httpOnly: true,
			path: '/api/v1/auth'
		})
		expect(mockRes.json).toHaveBeenCalled()
	})

	it('should set cookies without options using an empty options object', () => {
		const cookie = vi.fn()
		mockRes.cookie = cookie
		mockRes.locals = {
			job: mockJob,
			useCaseResponse: {
				data: { ok: true },
				cookies: [{ name: 'plain', value: 'v' }]
			}
		}

		sendJsonMiddleware(mockReq as Request, mockRes as Response, mockNext)

		expect(cookie).toHaveBeenCalledWith('plain', 'v', {})
	})

	it('should call next when there is no useCaseResponse', () => {
		mockRes.locals = { job: mockJob }

		sendJsonMiddleware(mockReq as Request, mockRes as Response, mockNext)

		expect(mockNext).toHaveBeenCalledTimes(1)
		expect(mockRes.status).not.toHaveBeenCalled()
		expect(mockRes.json).not.toHaveBeenCalled()
	})
})
