/**
 * Leaf module: canonical list of database provider names.
 *
 * Imported by `services/config` for env validation and by
 * `providers/registry.ts` (compile-time parity via `satisfies`) so neither
 * side needs to import the other's heavy dependencies.
 */
export const DATABASE_PROVIDER_NAMES = ['postgres', 'redis', 'mongo'] as const

export type DatabaseProviderName = (typeof DATABASE_PROVIDER_NAMES)[number]
