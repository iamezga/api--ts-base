import type { Logger } from 'pino'

/**
 * How long a graceful shutdown may take before the process is force-exited.
 * Must stay below the orchestrator's termination grace period.
 */
export const SHUTDOWN_TIMEOUT_MS = 10_000

export interface GracefulShutdownDeps {
	logger: Logger
	/** Stops accepting new work (close HTTP server / queue workers). */
	stopAccepting: () => Promise<void> | void
	/** Releases resources (database clients, queue connections). */
	teardown: () => Promise<void>
	timeoutMs?: number
}

/**
 * Creates an idempotent shutdown handler for SIGTERM/SIGINT.
 *
 * Sequence: stop accepting new work → teardown resources → exit(0).
 * The whole sequence is bounded by `timeoutMs`: on timeout or error the
 * handler logs and exits(1) so orchestrators see a failed shutdown instead
 * of a hung process.
 */
export const createShutdownHandler = (
	deps: GracefulShutdownDeps
): ((signal: string) => Promise<void>) => {
	const timeoutMs = deps.timeoutMs ?? SHUTDOWN_TIMEOUT_MS
	let shuttingDown = false

	return async (signal: string) => {
		// SIGINT and SIGTERM can both arrive (e.g. tsx forwards SIGTERM
		// after SIGINT); run the teardown only once.
		if (shuttingDown) return
		shuttingDown = true

		deps.logger.info(`${signal} signal received. Shutting down gracefully.`)

		let rejectTimeout!: (error: Error) => void
		const timeout = new Promise<never>((_resolve, reject) => {
			rejectTimeout = reject
		})
		const timer = setTimeout(() => {
			rejectTimeout(new Error(`Graceful shutdown exceeded ${timeoutMs}ms`))
		}, timeoutMs)
		timer.unref()

		try {
			await Promise.race([
				(async () => {
					await deps.stopAccepting()
					await deps.teardown()
				})(),
				timeout
			])
			clearTimeout(timer)
			process.exit(0)
		} catch (error) {
			clearTimeout(timer)
			deps.logger.error({ error }, 'Error during graceful shutdown')
			process.exit(1)
		}
	}
}
