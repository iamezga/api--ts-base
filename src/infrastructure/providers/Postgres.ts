import { AppError, HttpStatusCode } from '@/errors'
import { PrismaClient } from '@/generated/prisma/client'
import { LogEvent } from '@/generated/prisma/internal/prismaNamespace'
import { ProviderInterface } from '@/types/providers/ProviderInterface'
import { PrismaPg } from '@prisma/adapter-pg'

import { Logger } from 'pino'

/**
 * @class Postgres
 * @description PostgreSQL database provider using Prisma ORM with pg adapter.
 *
 * This provider manages the PostgreSQL connection lifecycle and configures
 * Prisma Client with proper logging, connection pooling, and event handlers.
 *
 * @implements {ProviderInterface}
 */
export class Postgres implements ProviderInterface {
	private client: PrismaClient | null = null
	public displayName = 'PostgreSQL (Prisma)'

	constructor(
		private config: { url: string },
		private logger: Logger
	) {}

	/**
	 * Connects Prisma client if not already connected.
	 * @returns {Promise<PrismaClient>} The connected Prisma client instance.
	 * @throws {AppError} if the connection URL is not configured.
	 */
	public async connect(): Promise<PrismaClient> {
		if (this.client) {
			this.logger.info(`${this.displayName} already connected.`)
			return this.client
		}

		if (!this.config.url) {
			this.logger.error(`${this.displayName} URL is not configured.`)
			throw new AppError(
				`${this.displayName} URL is not configured.`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		try {
			const adapter = new PrismaPg({ connectionString: this.config.url })
			this.client = new PrismaClient({
				adapter,
				log: [
					{ level: 'query', emit: 'event' },
					{ level: 'error', emit: 'event' },
					{ level: 'info', emit: 'event' },
					{ level: 'warn', emit: 'event' }
				]
			})

			this.client.$on(<never>'error', (e: LogEvent) =>
				this.logger.error(`Prisma Error: ${e.message}`)
			)
			this.client.$on(<never>'info', (e: LogEvent) =>
				this.logger.debug(`Prisma Info: ${e.message}`)
			)
			this.client.$on(<never>'warn', (e: LogEvent) =>
				this.logger.warn(`Prisma Warn: ${e.message}`)
			)

			await this.client.$connect()
			this.logger.info(`${this.displayName} connected successfully.`)
			return this.client
		} catch (error: unknown) {
			this.logger.error({ error }, `Failed to connect ${this.displayName}`)
			throw error
		}
	}

	/**
	 * Disconnects the Prisma client and releases all connections.
	 * @returns {Promise<void>}
	 */
	public async disconnect(): Promise<void> {
		if (this.client) {
			await this.client.$disconnect()
			this.client = null
			this.logger.info(`${this.displayName} disconnected.`)
		}
	}

	/**
	 * Resets the internal client reference for testing purposes.
	 * ⚠️ For testing only - does not disconnect active connections.
	 */
	public __resetForTests() {
		this.client = null
	}
}
