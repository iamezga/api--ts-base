import { vi } from 'vitest'
import { config } from './config'

describe('Application Configuration', () => {
	const originalEnv = process.env

	beforeEach(() => {
		// Clean the module cache to reload config fresh
		vi.resetModules()
		process.env = { ...originalEnv }
	})

	afterAll(() => {
		process.env = originalEnv
	})

	it('should load configuration successfully', () => {
		expect(config).toBeDefined()
	})

	it('should return default values when environment variables are not set', async () => {
		delete process.env.NODE_ENV
		delete process.env.PORT

		// reload config
		const { config: reloadedConfig } = await import('./config')

		expect(reloadedConfig.get('env')).toBe('development')
		expect(reloadedConfig.get('port')).toBe(5000)
	})

	it('should load values from environment variables', async () => {
		process.env.NODE_ENV = 'production'
		process.env.PORT = '3000'

		const { config: reloadedConfig } = await import('./config')

		expect(reloadedConfig.get('env')).toBe('production')
		expect(reloadedConfig.get('port')).toBe(3000)
	})

	it('should throw an error if an environment variable has an invalid format, even with a default', async () => {
		process.env.PORT = 'invalid_port_string'

		await expect(async () => {
			await import('./config')
		}).rejects.toThrow(/port: ports must be within range 0 - 65535/)
	})

	it('should reject unknown database providers', async () => {
		process.env.DATABASE_PROVIDERS = 'postgres,unknown'

		await expect(async () => {
			await import('./config')
		}).rejects.toThrow(/Unknown database provider/)
	})

	it('should reject unknown queue providers', async () => {
		process.env.QUEUE_PROVIDER = 'unknown'

		await expect(async () => {
			await import('./config')
		}).rejects.toThrow(/queue.provider/)
	})

	it('should default queue provider to bullmq', async () => {
		delete process.env.QUEUE_PROVIDER

		const { config: reloadedConfig } = await import('./config')

		expect(reloadedConfig.get('queue.provider')).toBe('bullmq')
	})

	it('should reject provider names inherited from Object.prototype', async () => {
		process.env.DATABASE_PROVIDERS = 'postgres,constructor'

		await expect(async () => {
			await import('./config')
		}).rejects.toThrow(/Unknown database provider/)
	})

	it('should accept comma-separated database providers', async () => {
		process.env.DATABASE_PROVIDERS = 'postgres, redis'

		const { config: reloadedConfig } = await import('./config')

		expect(reloadedConfig.get('database.providers')).toEqual([
			'postgres',
			'redis'
		])
	})

	it('should default log level to debug outside production when LOG_LEVEL is unset', async () => {
		delete process.env.LOG_LEVEL
		process.env.NODE_ENV = 'development'

		const { config: reloadedConfig } = await import('./config')

		expect(reloadedConfig.get('log.level')).toBe('debug')
	})

	it('should keep the configured log level in production when LOG_LEVEL is unset', async () => {
		delete process.env.LOG_LEVEL
		process.env.NODE_ENV = 'production'

		const { config: reloadedConfig } = await import('./config')

		expect(reloadedConfig.get('log.level')).toBe('info')
	})

	it('should reject a non-array database.providers value', () => {
		config.set('database.providers', {} as never)

		expect(() => config.validate({ allowed: 'strict' })).toThrow(
			/must be an array/
		)

		config.set('database.providers', ['postgres', 'redis', 'mongo'])
	})
})
