import { Mocked, vi } from 'vitest'
import { QueueName } from '../infrastructure/queues'
import { QueueManager } from '../infrastructure/queueManager'
import { JobScriptKeys } from '../jobScripts'
import { STABLE_USE_CASE_IDS } from '../core/registry'
import { JobInterface } from '../types/job/JobInterface'
import { JobService } from './jobService'

// Mock the queue object that would be returned by the queueManager
const mockQueue = {
	add: vi.fn()
}

// Mock the QueueManager dependency
const mockQueueManager: Mocked<QueueManager> = {
	get: vi.fn().mockReturnValue(mockQueue),
	initialize: vi.fn(),
	getAll: vi.fn(),
	shutdown: vi.fn()
}

describe('JobService', () => {
	let jobService: JobService

	beforeEach(() => {
		vi.clearAllMocks()
		jobService = new JobService(mockQueueManager)
	})

	it('should dispatch a job to the correct queue with the given payload and options', async () => {
		const queueName: QueueName = 'emails'
		const jobName = 'UserSendWelcomeEmailUseCase'
		const payload = {
			id: 'script-1',
			jobType: 'jobScript' as const,
			scriptName: 'CleanUpOldSessionsJob' as JobScriptKeys,
			jobData: { some: 'data' }
		}
		const options = { delayMs: 1000 }

		await jobService.dispatch(queueName, jobName, payload, options)

		// Verify that the correct queue was requested
		expect(mockQueueManager.get).toHaveBeenCalledWith(queueName)

		// Verify that the job was added to the queue with the correct payload
		expect(mockQueue.add).toHaveBeenCalledTimes(1)
		const [addedJobName, addedPayload, addedOptions] =
			mockQueue.add.mock.calls[0]

		expect(addedJobName).toBe(jobName)
		expect(addedPayload).toEqual(payload)
		expect(addedOptions).toEqual(options)
	})

	describe('dispatchUseCase', () => {
		it('should reject unknown use-case IDs', async () => {
			const mockJob = {
				getId: vi.fn().mockReturnValue('job-unknown'),
				getData: vi.fn().mockReturnValue({}),
				getMeta: vi.fn().mockReturnValue({}),
				getPublicUser: vi.fn().mockReturnValue(false)
			} as unknown as JobInterface

			expect(() =>
				jobService.dispatchUseCase('emails', 'unknown.use.case', mockJob)
			).toThrow('Unknown use-case identifier: "unknown.use.case"')
		})

		it('should dispatch a use case job correctly', async () => {
			const mockJob = {
				getId: vi.fn().mockReturnValue('job-123'),
				getData: vi.fn().mockReturnValue({ userId: 'user-1' }),
				getMeta: vi.fn().mockReturnValue({ source: 'api' }),
				getUser: vi.fn().mockReturnValue({ id: 'u1', organizationId: 'org1' }),
				getPublicUser: vi.fn().mockReturnValue(true)
			} as unknown as JobInterface

			await jobService.dispatchUseCase(
				'emails',
				STABLE_USE_CASE_IDS.user.create,
				mockJob,
				{
					priority: 1
				}
			)

			expect(mockQueueManager.get).toHaveBeenCalledWith('emails')
			expect(mockQueue.add).toHaveBeenCalledWith(
				'user.create',
				{
					payloadVersion: 1,
					jobType: 'useCase',
					useCaseId: 'user.create',
					jobData: {
						id: 'job-123',
						payload: { userId: 'user-1' },
						meta: { source: 'api' },
						user: { id: 'u1', organizationId: 'org1' }
					}
				},
				{ priority: 1 }
			)
		})

		it('should exclude user when getPublicUser returns false', async () => {
			const mockJob = {
				getId: vi.fn().mockReturnValue('job-456'),
				getData: vi.fn().mockReturnValue({ data: 'test' }),
				getMeta: vi.fn().mockReturnValue({}),
				getUser: vi.fn().mockReturnValue({ id: 'u2' }),
				getPublicUser: vi.fn().mockReturnValue(false)
			} as unknown as JobInterface

			await jobService.dispatchUseCase(
				'emails',
				STABLE_USE_CASE_IDS.auth.login,
				mockJob
			)
		})

		it('should use default options when not provided', async () => {
			const mockJob = {
				getId: vi.fn().mockReturnValue('job-789'),
				getData: vi.fn().mockReturnValue({}),
				getMeta: vi.fn().mockReturnValue({}),
				getPublicUser: vi.fn().mockReturnValue(false)
			} as unknown as JobInterface

			await jobService.dispatchUseCase(
				'emails',
				STABLE_USE_CASE_IDS.auth.logout,
				mockJob
			)

			expect(mockQueue.add).toHaveBeenCalledWith(
				'auth.logout',
				expect.any(Object),
				{}
			)
		})
	})

	describe('dispatchJobScript', () => {
		it('should dispatch a job script correctly', async () => {
			const mockJob = {
				getId: vi.fn().mockReturnValue('script-001'),
				getData: vi.fn().mockReturnValue({ scriptParam: 'value' })
			} as unknown as JobInterface

			await jobService.dispatchJobScript(
				'emails',
				'CleanUpOldSessionsJob' as JobScriptKeys,
				mockJob,
				{ priority: 2 }
			)

			expect(mockQueueManager.get).toHaveBeenCalledWith('emails')
			expect(mockQueue.add).toHaveBeenCalledWith(
				'CleanUpOldSessionsJob',
				{
					id: 'script-001',
					jobType: 'jobScript',
					scriptName: 'CleanUpOldSessionsJob',
					jobData: { scriptParam: 'value' }
				},
				{ priority: 2 }
			)
		})

		it('should use default options when not provided', async () => {
			const mockJob = {
				getId: vi.fn().mockReturnValue('script-002'),
				getData: vi.fn().mockReturnValue({})
			} as unknown as JobInterface

			await jobService.dispatchJobScript(
				'emails',
				'SomeScript' as unknown as JobScriptKeys,
				mockJob
			)

			expect(mockQueue.add).toHaveBeenCalledWith(
				'SomeScript',
				expect.any(Object),
				{}
			)
		})
	})
})
