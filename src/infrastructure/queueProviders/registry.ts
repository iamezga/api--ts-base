import type { Logger } from 'pino'

import { AppError, HttpStatusCode } from '@/errors'
import { Bullmq, createBullmqWorker } from '@/infrastructure/providers/Bullmq'
import type { QueueName } from '@/infrastructure/queues'
import type { Config } from '@/services/config'
import type {
	JobQueueProvider,
	WorkerJob,
	WorkerPort
} from '@/types/queue/QueuePort'
import type { QueueProviderName } from './providerNames'
import { QUEUE_PROVIDER_NAMES } from './providerNames'

export interface QueueProviderEntry {
	createProvider: (config: Config, logger: Logger) => JobQueueProvider
	createWorker: <TPayload>(
		config: Config,
		queueName: QueueName,
		handler: (job: WorkerJob<TPayload>) => Promise<unknown>
	) => WorkerPort
}

export const queueProviderRegistry = {
	bullmq: {
		createProvider: (config: Config, logger: Logger) =>
			new Bullmq(config.get('database.redis'), logger),
		createWorker: <TPayload>(
			config: Config,
			queueName: QueueName,
			handler: (job: WorkerJob<TPayload>) => Promise<unknown>
		) =>
			createBullmqWorker<TPayload>(
				queueName,
				config.get('database.redis'),
				handler
			)
	}
} as const satisfies Record<QueueProviderName, QueueProviderEntry>

export function resolveQueueProviderEntry(config: Config): QueueProviderEntry {
	const providerName = config.get('queue.provider') as QueueProviderName
	const entry =
		queueProviderRegistry[providerName as keyof typeof queueProviderRegistry]

	if (!entry) {
		throw new AppError(
			`Unknown queue provider "${providerName}". Available providers: ${QUEUE_PROVIDER_NAMES.join(', ')}`,
			HttpStatusCode.INTERNAL_SERVER_ERROR
		)
	}

	return entry
}
