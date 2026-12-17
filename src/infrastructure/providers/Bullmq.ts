import { AppError, HttpStatusCode } from '@/errors'
import { ProviderInterface } from '@/types/providers/ProviderInterface'
import { Job, JobsOptions, Queue, Worker } from 'bullmq'
import { Logger } from 'pino'
import { QUEUE_NAMES, QueueName } from '@/infrastructure/queues'
import {
	DispatchOptions,
	JobQueueProvider,
	QueuePort,
	WorkerJob,
	WorkerPort
} from '@/types/queue/QueuePort'

/**
 * Defines the names of all available queues in the application.
 * Add new queue names here when creating additional background job queues.
 *
 * @example
 * ```typescript
 * // Add a new queue
 * export const QUEUE_NAMES = ['emails', 'notifications', 'reports'] as const
 * ```
 */
export { QUEUE_NAMES, type QueueName } from '@/infrastructure/queues'

type QueuesMap = {
	[K in QueueName]?: Queue
}

export function toBullmqJobOptions(
	options?: DispatchOptions
): JobsOptions | undefined {
	if (!options) return undefined

	const jobOptions: JobsOptions = {}
	if (options.delayMs !== undefined) jobOptions.delay = options.delayMs
	if (options.priority !== undefined) jobOptions.priority = options.priority
	if (options.attempts !== undefined) jobOptions.attempts = options.attempts
	if (options.backoff) {
		jobOptions.backoff = {
			type: options.backoff.type,
			delay: options.backoff.delayMs
		}
	}
	return jobOptions
}

/**
 * @class Bullmq
 * @description BullMQ queue manager provider for background job processing.
 *
 * This provider initializes and manages BullMQ queues backed by Redis,
 * enabling reliable asynchronous job processing with features like:
 * - Job retries with exponential backoff
 * - Job prioritization
 * - Delayed/scheduled jobs
 * - Job progress tracking
 * - Queue metrics and monitoring
 *
 * Queue Configuration:
 * - Connection: Uses same Redis instance as other services
 * - Socket timeout: 3000ms
 * - Auto-removal: Completed jobs deleted immediately
 *
 * @implements {ProviderInterface}
 */
export class Bullmq implements ProviderInterface, JobQueueProvider {
	public displayName = 'BullMQ Queue Manager'
	private logger: Logger
	private queues: QueuesMap = {}

	private isConnected = false

	/**
	 * Creates a new BullMQ queue manager instance.
	 * @param {Object} connectionConfig - Redis connection configuration for BullMQ
	 * @param {string} connectionConfig.host - Redis server hostname
	 * @param {number} connectionConfig.port - Redis server port
	 * @param {string} connectionConfig.password - Redis authentication password (optional)
	 * @param {number} connectionConfig.db - Redis database number (0-15)
	 * @param {Logger} logger - Pino logger instance for queue events
	 */
	constructor(
		private readonly connectionConfig: {
			host: string
			port: number
			password: string
			db: number
		},
		logger: Logger
	) {
		this.logger = logger
	}

	/**
	 * Connects and initializes all queues defined in QUEUE_NAMES.
	 * Creates a Queue instance for each queue name with shared Redis connection.
	 * @returns {Promise<void>}
	 * @throws {AppError} If queue initialization fails
	 */
	public async connect(): Promise<void> {
		if (this.isConnected) {
			this.logger.info(`${this.displayName} already initialized.`)
			return
		}

		try {
			for (const name of QUEUE_NAMES) {
				this.queues[name] = new Queue(name, {
					connection: {
						host: this.connectionConfig.host,
						port: this.connectionConfig.port,
						password: this.connectionConfig.password || undefined,
						db: this.connectionConfig.db,
						socketTimeout: 3000
					},
					defaultJobOptions: {
						removeOnComplete: true
					}
				})
				this.logger.info(`Queue "${name}" initialized successfully.`)
			}
			this.isConnected = true
		} catch (error: unknown) {
			this.logger.error({ error }, `Failed to initialize ${this.displayName}`)
			throw error
		}
	}

	/**
	 * Retrieves a specific queue instance by name.
	 * @template K - The queue name type
	 * @param {K} name - The name of the queue to retrieve (must be in QUEUE_NAMES)
	 * @returns {Queue} The BullMQ Queue instance
	 * @throws {AppError} If the queue has not been initialized or doesn't exist
	 * @example
	 * ```typescript
	 * const emailQueue = bullmq.getQueue('emails')
	 * await emailQueue.add('sendWelcomeEmail', { userId: '123' })
	 * ```
	 */
	public getQueue<K extends QueueName>(name: K): QueuePort {
		const queue = this.queues[name]
		if (!queue) {
			throw new AppError(
				`Queue "${name}" not found or not initialized.`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}
		return {
			add: async (jobName, payload, options) => {
				await queue.add(jobName, payload, toBullmqJobOptions(options))
			},
			ping: async () => {
				await queue.waitUntilReady()
			}
		}
	}

	/**
	 * Gracefully closes all queue connections.
	 * Waits for pending operations to complete before closing.
	 * @returns {Promise<void>}
	 */
	public async disconnect(): Promise<void> {
		await Promise.all(Object.values(this.queues).map(q => q?.close()))
		this.queues = {}
		this.isConnected = false
		this.logger.info(`${this.displayName} disconnected.`)
	}

	/**
	 * Resets internal state for testing purposes.
	 * ⚠️ For testing only - does not close active queue connections.
	 */
	public __resetForTests() {
		this.queues = {}
		this.isConnected = false
	}
}

export function createBullmqWorker<TPayload>(
	queueName: QueueName,
	connectionConfig: {
		host: string
		port: number
		password: string
		db: number
	},
	handler: (job: WorkerJob<TPayload>) => Promise<unknown>
): WorkerPort {
	const worker = new Worker<TPayload>(
		queueName,
		async (job: Job<TPayload>) => {
			return handler({
				id: job.id,
				name: job.name,
				data: job.data,
				attemptsMade: job.attemptsMade
			})
		},
		{
			connection: {
				host: connectionConfig.host,
				port: connectionConfig.port,
				password: connectionConfig.password || undefined,
				db: connectionConfig.db
			},
			concurrency: 5,
			removeOnComplete: { count: 1000 },
			removeOnFail: { count: 5000 }
		}
	)

	const port: WorkerPort = {
		name: worker.name,
		close: () => worker.close(),
		on: (event, listener) => {
			worker.on(event, listener)
			return port
		}
	}
	return port
}
