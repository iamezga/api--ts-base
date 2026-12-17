import { describe, expect, it, vi } from 'vitest'

import type { Logger } from 'pino'
import type { Config } from '@/services/config'
import { EMAIL_PROVIDER_NAMES } from './providerNames'
import { emailProviderRegistry, resolveEmailProvider } from './registry'

vi.mock('./LogEmailProvider', () => ({
	LogEmailProvider: vi.fn(function () {
		return { name: 'log', send: vi.fn(), verify: vi.fn() }
	})
}))

vi.mock('./NodemailerProvider', () => ({
	NodemailerProvider: vi.fn(function () {
		return { name: 'nodemailer', send: vi.fn(), verify: vi.fn() }
	})
}))

describe('email provider registry', () => {
	it('keeps provider names and registry keys in parity', () => {
		expect([...EMAIL_PROVIDER_NAMES].sort()).toEqual(
			Object.keys(emailProviderRegistry).sort()
		)
	})

	it('creates the log provider', () => {
		const config = {
			get: (key: string) => (key === 'email.provider' ? 'log' : undefined)
		} as unknown as Config
		const logger = {} as Logger

		const provider = resolveEmailProvider(config, logger)

		expect(provider.name).toBe('log')
	})

	it('creates the nodemailer provider with email config', () => {
		const emailConfig = {
			provider: 'nodemailer',
			nodemailer: {
				host: 'smtp.example.com',
				port: 587,
				secure: false,
				auth: { user: 'user', pass: 'pass' },
				from: 'noreply@example.com'
			}
		}
		const config = {
			get: (key: string) =>
				key === 'email.provider'
					? 'nodemailer'
					: key === 'email'
						? emailConfig
						: undefined
		} as unknown as Config
		const logger = {} as Logger

		const provider = resolveEmailProvider(config, logger)

		expect(provider.name).toBe('nodemailer')
	})

	it('rejects an unknown provider at the resolution point', () => {
		const config = {
			get: () => 'unknown'
		} as unknown as Config

		expect(() => resolveEmailProvider(config, {} as Logger)).toThrow(
			/Unknown email provider "unknown". Available providers: log, nodemailer/
		)
	})
})
