import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLoggerMock } from '@/test-utils/mocks'
import { createShutdownHandler, SHUTDOWN_TIMEOUT_MS } from './gracefulShutdown'

const exitSpy = vi
	.spyOn(process, 'exit')
	.mockImplementation((() => {}) as never)

const setup = (
	overrides: Partial<Parameters<typeof createShutdownHandler>[0]> = {}
) => {
	const stopAccepting = vi.fn().mockResolvedValue(undefined)
	const teardown = vi.fn().mockResolvedValue(undefined)
	const logger = createLoggerMock()
	const handler = createShutdownHandler({
		logger,
		stopAccepting,
		teardown,
		...overrides
	})
	return { handler, stopAccepting, teardown, logger }
}

afterEach(() => {
	exitSpy.mockClear()
	vi.useRealTimers()
})

describe('createShutdownHandler', () => {
	it('should stop accepting, teardown and exit(0) on SIGTERM', async () => {
		const { handler, stopAccepting, teardown } = setup()

		await handler('SIGTERM')

		expect(stopAccepting).toHaveBeenCalledOnce()
		expect(teardown).toHaveBeenCalledOnce()
		expect(exitSpy).toHaveBeenCalledWith(0)
	})

	it('should run teardown only once when SIGINT and SIGTERM both arrive', async () => {
		const { handler, teardown } = setup()

		await Promise.all([handler('SIGINT'), handler('SIGTERM')])

		expect(teardown).toHaveBeenCalledOnce()
		expect(exitSpy).toHaveBeenCalledTimes(1)
		expect(exitSpy).toHaveBeenCalledWith(0)
	})

	it('should exit(1) and log when teardown throws', async () => {
		const teardown = vi.fn().mockRejectedValue(new Error('db close failed'))
		const { handler, logger } = setup({ teardown })

		await handler('SIGTERM')

		expect(exitSpy).toHaveBeenCalledWith(1)
		expect(logger.error).toHaveBeenCalled()
	})

	it('should exit(1) when shutdown exceeds the timeout', async () => {
		vi.useFakeTimers()
		const stopAccepting = vi.fn().mockReturnValue(new Promise(() => {}))
		const { handler, teardown } = setup({
			stopAccepting,
			timeoutMs: 1000
		})

		const pending = handler('SIGTERM')
		await vi.advanceTimersByTimeAsync(1100)
		await pending

		expect(exitSpy).toHaveBeenCalledWith(1)
		expect(teardown).not.toHaveBeenCalled()
	})

	it('should use SHUTDOWN_TIMEOUT_MS as default timeout', () => {
		expect(SHUTDOWN_TIMEOUT_MS).toBe(10_000)
	})
})
