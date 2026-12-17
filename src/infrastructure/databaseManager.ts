import { config } from '@/services/config'
import logger from '@/services/logger'

import { AppError, HttpStatusCode } from '@/errors'
import { PrismaClient } from '@/generated/prisma/client'
import { Db } from 'mongodb'
import { RedisClientType } from 'redis'
import type { Mongo } from './providers/Mongo'
import type { Postgres } from './providers/Postgres'
import type { Redis } from './providers/Redis'
import { databaseProviderRegistry } from './providers/registry'

export type Provider = keyof typeof databaseProviderRegistry
export const PROVIDERS = Object.freeze(
	Object.keys(databaseProviderRegistry)
) as readonly Provider[]

export type DatabaseClientsMap = {
	postgres: PrismaClient
	mongo: Db
	redis: RedisClientType
}

export type ProviderClassesMap = {
	postgres: Postgres
	mongo: Mongo
	redis: Redis
}

type Registry = {
	[P in Provider]: {
		provider: ProviderClassesMap[P]
		instance?: DatabaseClientsMap[P]
	}
}

const registry = Object.fromEntries(
	Object.entries(databaseProviderRegistry).map(([key, entry]) => [
		key,
		{ provider: entry.create(config, logger) }
	])
) as Registry

export interface DatabaseManager {
	initialize(): Promise<void>
	shutdown(): Promise<void>
	get<P extends Provider>(key: P): DatabaseClientsMap[P]
	getAll(): DatabaseClientsMap
	getInitialized(): Partial<DatabaseClientsMap>
	getStatus(): Record<Provider, { initialized: boolean; message?: string }>
}

/**
 * @const databaseManager
 * @description A singleton object that manages the lifecycle (initialization, shutdown)
 * and access to all external database services.
 */
export const databaseManager: DatabaseManager = {
	/**
	 * Initialize and connect the providers.
	 * @returns {Promise<void>}
	 */
	async initialize(): Promise<void> {
		const configured =
			(config.get('database.providers') as Provider[] | undefined) ??
			(PROVIDERS as unknown as Provider[])
		const targets = configured
		const started: Provider[] = []

		try {
			await Promise.all(
				targets.map(async key => {
					const entry = registry[key]
					if (!entry.instance) {
						entry.instance = await entry.provider.connect()
						started.push(key)
					}
				})
			)
		} catch (error: unknown) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown initialization error'
			logger.error(`DatabaseManager: initialization failed: ${errorMessage}`)
			// attempt to cleanup started providers
			await Promise.all(
				started.map(async k => {
					try {
						await registry[k].provider.disconnect()
						// eslint-disable-next-line @typescript-eslint/no-unused-vars
					} catch (_e: unknown) {
						// ignore
					}
					registry[k].instance = undefined
				})
			)
			throw new AppError(
				`DatabaseManager: Failed to initialize providers: ${errorMessage}`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}
	},

	/**
	 * Gracefully disconnects all initialized providers.
	 * @returns {Promise<void>}
	 */
	async shutdown(): Promise<void> {
		for (const key of Object.keys(registry) as Provider[]) {
			const entry = registry[key]
			if (entry.instance) {
				try {
					await entry.provider.disconnect()
				} catch (e) {
					logger.warn(
						`DatabaseManager: error disconnecting ${key}: ${
							(e as Error).message
						}`
					)
				}
				entry.instance = undefined
			}
		}
	},

	/**
	 * Retrieves the client instance for a given provider.
	 * @template P
	 * @param {P} key - The key of the provider to retrieve.
	 * @returns {DatabaseClientsMap[P]} The initialized client instance.
	 * @throws {AppError} If the provider has not been initialized.
	 */
	get<P extends Provider>(key: P): DatabaseClientsMap[P] {
		const entry = registry[key]
		if (!entry?.instance) {
			throw new AppError(
				`Provider "${key}" not initialized.`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		return entry.instance
	},

	/**
	 * Retrieves all initialized provider client instances.
	 * @returns {DatabaseClientsMap} A map of all provider clients.
	 * @throws {AppError} If any configured provider has not been initialized.
	 */
	getAll(): DatabaseClientsMap {
		const configured =
			(config.get('database.providers') as Provider[] | undefined) ??
			(PROVIDERS as unknown as Provider[])
		return Object.fromEntries(
			configured.map(key => {
				const entry = registry[key]
				if (!entry?.instance)
					throw new AppError(
						`Provider "${key}" not initialized.`,
						HttpStatusCode.INTERNAL_SERVER_ERROR
					)
				return [key, entry.instance]
			})
		) as DatabaseClientsMap
	},

	getInitialized(): Partial<DatabaseClientsMap> {
		return Object.fromEntries(
			Object.entries(registry)
				.filter(([, entry]) => Boolean(entry.instance))
				.map(([k, entry]) => [k, entry.instance])
		) as Partial<DatabaseClientsMap>
	},

	getStatus(): Record<Provider, { initialized: boolean; message?: string }> {
		const status = {} as Record<
			Provider,
			{ initialized: boolean; message?: string }
		>
		for (const key of PROVIDERS) {
			const entry = registry[key]
			status[key] = { initialized: Boolean(entry.instance) }
		}
		return status
	}
}

/**
 * Test helper: resets the internal registry and disconnects any active clients.
 * Useful for isolating test cases that exercise initialization logic.
 */
export const resetDatabaseManager = async (): Promise<void> => {
	for (const key of Object.keys(registry) as Provider[]) {
		const entry = registry[key]
		if (entry.instance) {
			try {
				await entry.provider.disconnect()
				// eslint-disable-next-line @typescript-eslint/no-unused-vars
			} catch (_e) {
				// swallow errors in test cleanup
			}
			entry.instance = undefined
		}
	}
}
