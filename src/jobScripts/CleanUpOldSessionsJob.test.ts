import { vi } from 'vitest'
import { DependencyContainer } from '../types/core/dependencyContainer'
import {
	createLoggerMock,
	createRepositoryManagerMock
} from '@/test-utils/mocks'
import {
	JobScriptContext,
	JobScriptPayload
} from '../types/jobScript/JobScriptInterface'
import { CleanUpOldSessionsJob } from './CleanUpOldSessionsJob'

describe('CleanUpOldSessionsJob', () => {
	let jobScript: CleanUpOldSessionsJob
	let mockLogger: ReturnType<typeof createLoggerMock>
	let mockContainer: DependencyContainer
	let context: JobScriptContext

	beforeEach(() => {
		vi.clearAllMocks()
		vi.useFakeTimers()

		mockLogger = createLoggerMock()

		mockContainer = {
			repositoryManager: createRepositoryManagerMock(),
			libs: {
				crypto: {} as unknown as DependencyContainer['libs']['crypto'],
				argon2: {} as unknown as DependencyContainer['libs']['argon2'],
				jwt: {} as unknown as DependencyContainer['libs']['jwt'],
				ms: {} as unknown as DependencyContainer['libs']['ms']
			},
			config: {} as unknown as DependencyContainer['config'],
			services: {} as unknown as DependencyContainer['services']
		} as unknown as DependencyContainer

		context = {
			logger: mockLogger as unknown as JobScriptContext['logger'],
			container: mockContainer
		}

		jobScript = new CleanUpOldSessionsJob()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	describe('run', () => {
		it('should execute successfully with default olderThanDays', async () => {
			const payload: JobScriptPayload = {}

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			const result = await promise

			expect(mockLogger.info).toHaveBeenCalledWith(
				'Starting cleanup of sessions older than 30 days.'
			)
			expect(mockLogger.info).toHaveBeenCalledWith(
				'Session cleanup finished successfully.'
			)
			expect(result).toEqual({
				success: true,
				cleaned: 123,
				date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/)
			})
		})

		it('should execute with custom olderThanDays', async () => {
			const payload: JobScriptPayload = { olderThanDays: 60 }

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			await promise

			expect(mockLogger.info).toHaveBeenCalledWith(
				'Starting cleanup of sessions older than 60 days.'
			)
		})

		it('should use olderThanDays from payload', async () => {
			const payload: JobScriptPayload = { olderThanDays: 90 }

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			await promise

			expect(mockLogger.info).toHaveBeenCalledWith(
				'Starting cleanup of sessions older than 90 days.'
			)
		})

		it('should return success with cleaned count', async () => {
			const payload: JobScriptPayload = {}

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			const result = (await promise) as {
				success: boolean
				cleaned: number
				date: unknown
			}

			expect(result.success).toBe(true)
			expect(result.cleaned).toBe(123)
			expect(result.date).toBeDefined()
		})

		it('should simulate DB work with 2 second delay', async () => {
			const payload: JobScriptPayload = {}
			const startTime = Date.now()

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			await promise

			const endTime = Date.now()
			expect(endTime - startTime).toBeGreaterThanOrEqual(2000)
		})

		it('should log start and finish messages', async () => {
			const payload: JobScriptPayload = { olderThanDays: 15 }

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			await promise

			expect(mockLogger.info).toHaveBeenCalledTimes(2)
			expect(mockLogger.info).toHaveBeenNthCalledWith(
				1,
				'Starting cleanup of sessions older than 15 days.'
			)
			expect(mockLogger.info).toHaveBeenNthCalledWith(
				2,
				'Session cleanup finished successfully.'
			)
		})

		it('should return an ISO timestamp in the result', async () => {
			const payload: JobScriptPayload = {}

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			const result = (await promise) as { date: string }

			expect(result.date).toMatch(/^\d{4}-\d{2}-\d{2}T/)
		})

		it('should handle olderThanDays = 0', async () => {
			const payload: JobScriptPayload = { olderThanDays: 0 }

			const promise = jobScript.run(payload, context)
			vi.advanceTimersByTime(2000)
			await promise

			expect(mockLogger.info).toHaveBeenCalledWith(
				'Starting cleanup of sessions older than 0 days.'
			)
		})
	})
})
