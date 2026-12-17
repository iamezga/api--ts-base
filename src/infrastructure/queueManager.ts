import { AppError, HttpStatusCode } from '@/errors'
import { config } from '@/services/config'
import logger from '@/services/logger'
import { QUEUE_NAMES, QueueName } from './queues'
import { QueuePort } from '@/types/queue/QueuePort'
import { resolveQueueProviderEntry } from './queueProviders/registry'

export type QueueMap = {
	[K in QueueName]: QueuePort
}

export interface QueueManager {
	initialize(): Promise<void>
	get<K extends QueueName>(name: K): QueueMap[K]
	getAll(): QueueMap
	shutdown(): Promise<void>
}

const queueProviderEntry = resolveQueueProviderEntry(config)
const queueProvider = queueProviderEntry.createProvider(config, logger)

const initializedQueues: Partial<QueueMap> = {}

export const queueManager: QueueManager = {
	async initialize() {
		await queueProvider.connect()
		for (const name of QUEUE_NAMES) {
			initializedQueues[name] = queueProvider.getQueue(name)
		}
	},
	get<K extends QueueName>(name: K): QueueMap[K] {
		const queue = initializedQueues[name]
		if (!queue)
			throw new AppError(
				`Queue "${name}" not found.`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		return queue as QueueMap[K]
	},
	getAll(): QueueMap {
		return initializedQueues as QueueMap
	},
	async shutdown(): Promise<void> {
		await queueProvider.disconnect()
		// Clear internal state for test isolation
		Object.keys(initializedQueues).forEach(
			key => delete initializedQueues[key as QueueName]
		)
	}
}
