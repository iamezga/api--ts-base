import { AppError, HttpStatusCode } from '@/errors'
import { ProviderInterface } from '@/types/providers/ProviderInterface'
import { Db, MongoClient } from 'mongodb'
import { Logger } from 'pino'

/**
 * @class Mongo
 * @description MongoDB database provider using native MongoDB driver.
 *
 * This provider manages MongoDB connection lifecycle with automatic
 * reconnection, event handling, and proper error logging.
 *
 * Use Cases:
 * - Audit logs: High write throughput with flexible schema
 * - Event sourcing: Append-only data patterns
 * - Document storage: Unstructured or semi-structured data
 *
 * @implements {ProviderInterface}
 */
export class Mongo implements ProviderInterface {
	private client: MongoClient | null = null
	private instance: Db | null = null
	public displayName = 'MongoDB'

	constructor(
		private config: {
			url: string
			db: string
		},
		private logger: Logger
	) {}

	/**
	 * Connects to MongoDB and returns the database instance.
	 * Automatically sets up event handlers for connection monitoring.
	 * @returns {Promise<Db>} The MongoDB database instance
	 * @throws {AppError} If connection URL or database name is not configured
	 */
	public async connect(): Promise<Db> {
		if (!this.config.url) {
			this.logger.error(`${this.displayName} URL is not configured.`)
			throw new AppError(
				`${this.displayName} URL is not configured.`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		if (!this.config.db) {
			this.logger.error(`${this.displayName} database name is not configured.`)
			throw new AppError(
				'MongoDB database name is not configured.',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		if (this.client && this.instance) {
			this.logger.info(`${this.displayName} client already connected.`)
			return this.instance
		}

		try {
			this.client = new MongoClient(this.config.url)
			await this.client.connect()
			this.instance = this.client.db(this.config.db)

			this.client.on('close', () =>
				this.logger.warn('MongoDB connection closed.')
			)
			this.client.on('reconnect', () =>
				this.logger.info('MongoDB reconnected.')
			)
			this.client.on('error', (err: Error) =>
				this.logger.error({ err }, 'MongoDB error')
			)

			this.logger.info(`${this.displayName} connected successfully.`)
			return this.instance
		} catch (error: unknown) {
			this.logger.error({ error }, `Failed to connect ${this.displayName}`)
			throw error
		}
	}

	/**
	 * Disconnects from MongoDB and cleans up resources.
	 * @returns {Promise<void>}
	 */
	public async disconnect(): Promise<void> {
		if (this.client) {
			await this.client.close()
			this.client = null
			this.instance = null
			this.logger.info(`${this.displayName} disconnected.`)
		}
	}

	/**
	 * Resets internal state for testing purposes.
	 * ⚠️ For testing only - does not close active connections.
	 */
	public __resetForTests() {
		this.client = null
		this.instance = null
	}
}
