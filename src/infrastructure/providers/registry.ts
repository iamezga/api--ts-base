import type { Logger } from 'pino'

import type { Config } from '@/services/config'
import { Mongo } from './Mongo'
import { Postgres } from './Postgres'
import { Redis } from './Redis'
import type { DatabaseProviderName } from './providerNames'

type DatabaseProviderRegistryEntry = {
	create: (config: Config, logger: Logger) => unknown
}

/**
 * Single source of truth for database providers. Keys must match
 * `DATABASE_PROVIDER_NAMES` exactly — enforced at compile time by `satisfies`.
 * Adding a provider: add its name to `providerNames.ts`, add an entry here,
 * and extend `DatabaseClientsMap`/`ProviderClassesMap` in `databaseManager.ts`.
 */
export const databaseProviderRegistry = {
	postgres: {
		create: (config: Config, logger: Logger) =>
			new Postgres(config.get('database.postgres'), logger)
	},
	redis: {
		create: (config: Config, logger: Logger) =>
			new Redis(config.get('database.redis'), logger)
	},
	mongo: {
		create: (config: Config, logger: Logger) =>
			new Mongo(config.get('database.mongo'), logger)
	}
} as const satisfies Record<DatabaseProviderName, DatabaseProviderRegistryEntry>
