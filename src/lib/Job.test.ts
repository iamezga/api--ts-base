import { AuthenticatedUser } from '@/modules/user/entities/User'
import { JobMetaInterface } from '@/types/job/JobMetaInterface'
import { Logger } from 'pino'
import { Mocked, vi } from 'vitest'
import { createLoggerMock } from '@/test-utils/mocks'
import { Job } from './Job'

describe('Job', () => {
	let logger: Mocked<Logger>

	beforeEach(() => {
		logger = createLoggerMock()
	})

	beforeAll(() => {
		vi.spyOn(console, 'info').mockImplementation(() => {})
	})

	afterAll(() => {
		;(logger.debug as Mocked<Logger>['info']).mockRestore()
	})

	const createMeta = (status = 'pending'): JobMetaInterface => ({
		timestamp: Date.now(),
		method: 'POST',
		url: '/test',
		status
	})

	const createUser = (): AuthenticatedUser => ({
		id: 'user-1',
		email: 'test@example.com',
		name: 'Test',
		surname: 'User',
		status: 'active',
		config: { theme: 'dark' },
		memberships: [],
		membership: undefined,
		lastLogin: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		deletedAt: null
	})

	const baseOptions = (
		logger: Logger
	): ConstructorParameters<typeof Job>[0] => ({
		id: 'job-1',
		attempts: 1,
		meta: createMeta(),
		user: createUser(),
		logger
	})

	it('should initialize defaults when data, meta and recaptchaResponse are missing', () => {
		const job = new Job({
			id: 'job-2',
			attempts: 0,
			logger
			// no data
			// no meta
			// no recaptchaResponse
		} as unknown as ConstructorParameters<typeof Job>[0])

		expect(job.getData()).toEqual({}) // default from ?? {}
		expect(job.getRecaptchaResponse()).toBeUndefined() // no value assigned
		expect(job.getMeta()).toEqual({}) // default from ?? {}
	})

	it('should initialize and clone data in constructor', () => {
		const options = baseOptions(logger)
		const job = new Job(options)
		expect(job.getId()).toBe('job-1')
		expect(job.getAttempts()).toBe(1)
		expect(job.getData()).toEqual({})
		expect(job.getMeta()).toMatchObject({ status: 'pending' })
		expect(job.getUser()).toEqual(options.user)
		expect(job.getRecaptchaResponse()).toBe(undefined)
	})

	it('should set and get meta correctly', () => {
		const job = new Job(baseOptions(logger))
		job.setMeta(createMeta('updated'))
		expect(job.getMeta()).toMatchObject({ status: 'updated' })
	})

	it('should update meta partially', () => {
		const job = new Job(baseOptions(logger))
		job.updateMeta({ foo: 'bar' })
		expect(job.getMeta()).toMatchObject({ status: 'pending', foo: 'bar' })
	})

	it('should set and get data correctly', () => {
		const job = new Job(baseOptions(logger))
		job.setData({ foo: 'bar' })
		job.setData({ baz: 'qux' })
		expect(job.getData()).toEqual({ foo: 'bar', baz: 'qux' })
	})

	it('should set and get user correctly', () => {
		const job = new Job(baseOptions(logger))
		const newUser: AuthenticatedUser = { ...createUser(), id: 'user-2' }
		job.setUser(newUser)
		expect(job.getUser()).toEqual(newUser)
	})

	it('should throw if user is missing in context', () => {
		const job = new Job({ ...baseOptions(logger), user: undefined })
		expect(() => job.getUser()).toThrow('User data is missing in Job context')
	})

	it('should return public user DTO without sensitive data', () => {
		const job = new Job(baseOptions(logger))
		expect(job.getPublicUser()).toEqual({
			id: 'user-1',
			email: 'test@example.com',
			name: 'Test',
			surname: 'User',
			status: 'active',
			config: { theme: 'dark' },
			memberships: []
		})
	})

	it('should return undefined from getPublicUser if no user', () => {
		const job = new Job({ ...baseOptions(logger), user: undefined })
		expect(job.getPublicUser()).toBeUndefined()
	})

	it('should get and set attempts', () => {
		const job = new Job(baseOptions(logger))
		job.setAttempts(5)
		expect(job.getAttempts()).toBe(5)
	})

	it('should return initial progress as 0', () => {
		const job = new Job(baseOptions(logger))
		expect(job.getProgress()).toBe(0)
	})

	it('should update meta on markFailed', () => {
		const job = new Job(baseOptions(logger))
		const err = new Error('boom')
		job.markFailed('E123', err)
		const meta = job.getMeta()
		expect(meta.status).toBe('failed')
		expect(meta.errorId).toBe('E123')
	})

	it('should update meta on markCompleted', () => {
		const job = new Job(baseOptions(logger))
		job.markCompleted()
		expect(job.getMeta().status).toBe('completed')
		expect(logger.debug).toHaveBeenCalledTimes(1)
		expect(logger.debug).toHaveBeenCalledWith(
			expect.stringContaining('[Job job-1] Completed')
		)
	})

	it('should update meta on markInProgress', () => {
		const job = new Job(baseOptions(logger))
		job.markInProgress()
		expect(job.getMeta().status).toBe('in_progress')
	})

	it('should update progress and meta when markInProgress is called with value', () => {
		const job = new Job(baseOptions(logger))
		job.markInProgress(42)
		expect(job.getProgress()).toBe(42)
		expect(job.getMeta().status).toBe('in_progress')
	})

	it('should update progress on updateProgress', () => {
		const job = new Job(baseOptions(logger))
		job.updateProgress(77)
		expect(job.getProgress()).toBe(77)
	})

	it('should get and set recaptcha response', () => {
		const job = new Job(baseOptions(logger))
		job.setRecaptchaResponse('new-token')
		expect(job.getRecaptchaResponse()).toBe('new-token')
	})
})
