import { AppError, HttpStatusCode } from '@/errors'
import { config } from '@/services/config'
import logger from '@/services/logger'
import { databaseManager, Provider } from './databaseManager'
import { queueManager } from './queueManager'

export const infrastructureManager = {
	async initialize(): Promise<void> {
		logger.info('Initializing all infrastructure services...')
		await databaseManager.initialize()

		const auditProvider = config.get('audit.provider') as Provider

		try {
			databaseManager.get(auditProvider)
		} catch (err) {
			logger.error(
				{ err },
				`Audit DB client (${auditProvider}) not initialized`
			)
			throw new AppError(
				`Audit DB client "${auditProvider}" failed to initialize: ${
					(err as Error).message
				}`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		await queueManager.initialize()
		logger.info('All infrastructure services initialized successfully.')
	},

	async shutdown(): Promise<void> {
		logger.info('Shutting down all infrastructure services...')
		await databaseManager.shutdown()
		await queueManager.shutdown()
		logger.info('All infrastructure services shut down successfully.')
	}
}
