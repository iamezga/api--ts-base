import { config } from '@/services/config'
import logger from '@/services/logger'
import { validateConfig } from './core/configValidator'
import { validateUseCases } from './core/useCaseValidator'
import { app } from './http/app'
import { infrastructureManager } from './infrastructure'
import { createShutdownHandler } from './lib/gracefulShutdown'
import { applicationRegistry } from './modules/applicationManifest'

;(async () => {
	try {
		validateConfig()
		await infrastructureManager.initialize()

		// Validate implementation of private use cases before serving traffic.
		// Requires infrastructure: getContainer() resolves repositories eagerly.
		validateUseCases()
		logger.info(
			applicationRegistry.getWiringReport(),
			'Application registry wiring validated'
		)

		const server = app.listen(config.get('port') || 5000, () =>
			logger.info(`Running on port ${config.get('port')}`)
		)

		const shutdown = createShutdownHandler({
			logger,
			stopAccepting: () =>
				new Promise<void>(resolve => {
					// close() waits for in-flight requests; closeIdleConnections()
					// releases keep-alive sockets so shutdown is not held open.
					server.close(() => resolve())
					server.closeIdleConnections()
				}),
			teardown: () => infrastructureManager.shutdown()
		})
		process.on('SIGTERM', () => shutdown('SIGTERM'))
		process.on('SIGINT', () => shutdown('SIGINT'))
	} catch (error: unknown) {
		const message = error instanceof Error ? error.message : String(error)
		logger.error(`Failed to start application: ${message}`)
		await infrastructureManager.shutdown()
		process.exit(1)
	}
})()
