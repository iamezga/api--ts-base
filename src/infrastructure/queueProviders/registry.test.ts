import { describe, expect, it, vi } from 'vitest'

import type { Config } from '@/services/config'
import type { Logger } from 'pino'
import { Bullmq, createBullmqWorker } from '@/infrastructure/providers/Bullmq'
import { QUEUE_PROVIDER_NAMES } from './providerNames'
import { queueProviderRegistry, resolveQueueProviderEntry } from './registry'

const redisConfig = { host: 'localhost', port: 6379, password: '', db: 0 }

vi.mock('@/infrastructure/providers/Bullmq', () => ({
	Bullmq: vi.fn(function () {
		return {
			connect: vi.fn(),
			disconnect: vi.fn(),
			getQueue: vi.fn()
		}
	}),
	createBullmqWorker: vi.fn(() => ({
		name: 'emails',
		close: vi.fn(),
		on: vi.fn()
	}))
}))

describe('queue provider registry', () => {
	it('keeps provider names and registry keys in parity', () => {
		expect([...QUEUE_PROVIDER_NAMES].sort()).toEqual(
			Object.keys(queueProviderRegistry).sort()
		)
	})

	it('resolves the configured bullmq provider', () => {
		const config = {
			get: (key: string) => (key === 'queue.provider' ? 'bullmq' : undefined)
		} as unknown as Config

		expect(resolveQueueProviderEntry(config)).toBe(queueProviderRegistry.bullmq)
	})

	it('rejects an unknown provider at the single resolution point', () => {
		const config = {
			get: () => 'unknown'
		} as unknown as Config

		expect(() => resolveQueueProviderEntry(config)).toThrow(
			/Unknown queue provider "unknown". Available providers: bullmq/
		)
	})

	it('creates the producer-side provider through the bullmq entry', () => {
		const config = {
			get: (key: string) => (key === 'queue.provider' ? 'bullmq' : redisConfig)
		} as unknown as Config
		const logger = {} as Logger

		const provider = queueProviderRegistry.bullmq.createProvider(config, logger)

		expect(Bullmq).toHaveBeenCalledWith(redisConfig, logger)
		expect(provider).toMatchObject({
			connect: expect.any(Function),
			disconnect: expect.any(Function),
			getQueue: expect.any(Function)
		})
	})

	it('creates the worker-side port through the bullmq entry', () => {
		const config = {
			get: (key: string) => (key === 'queue.provider' ? 'bullmq' : redisConfig)
		} as unknown as Config
		const handler = vi.fn().mockResolvedValue(undefined)

		const worker = queueProviderRegistry.bullmq.createWorker(
			config,
			'emails',
			handler
		)

		expect(createBullmqWorker).toHaveBeenCalledWith(
			'emails',
			redisConfig,
			handler
		)
		expect(worker).toMatchObject({
			name: 'emails',
			close: expect.any(Function),
			on: expect.any(Function)
		})
	})
})
