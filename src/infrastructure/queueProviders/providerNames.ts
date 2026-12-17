/**
 * Canonical queue provider names.
 *
 * Imported by config and the queue provider registry so validation and runtime
 * resolution share the same closed set.
 */
export const QUEUE_PROVIDER_NAMES = ['bullmq'] as const

export type QueueProviderName = (typeof QUEUE_PROVIDER_NAMES)[number]
