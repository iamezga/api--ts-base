export const QUEUE_NAMES = ['emails', 'maintenance'] as const

export type QueueName = (typeof QUEUE_NAMES)[number]
