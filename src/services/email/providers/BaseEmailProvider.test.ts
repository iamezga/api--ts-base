import { Logger } from 'pino'
import { Mock } from 'vitest'
import { EmailProviderError } from '../../../errors'
import { EmailSendOptions } from '../../../types/services'
import { BaseEmailProvider } from './BaseEmailProvider'
import { createLoggerMock } from '@/test-utils/mocks'

// Concrete implementation for testing
class TestEmailProvider extends BaseEmailProvider {
	readonly name = 'test'
	sendCalled = false
	verifyCalled = false

	constructor(logger: Logger) {
		super(logger)
	}

	async send(_options: EmailSendOptions): Promise<void> {
		this.sendCalled = true
	}

	async verify(): Promise<void> {
		this.verifyCalled = true
	}

	public callNormalizeRecipients(recipients: string | string[]): string[] {
		return this.normalizeRecipients(recipients)
	}

	public callEnsureRecipients(recipients: string | string[]): string[] {
		return this.ensureRecipients(recipients)
	}

	public callIsValidEmail(email: string): boolean {
		return this.isValidEmail(email)
	}

	public callEnsureText(html?: string, text?: string): string | undefined {
		return this.ensureText(html, text)
	}

	public callHandleError(
		error: unknown,
		context?: Partial<EmailSendOptions>
	): void {
		this.handleError(error, context)
	}
}

const createLogger = (): Logger => {
	const logger = createLoggerMock()
	;(logger.child as Mock).mockReturnValue(logger)
	return logger
}

describe('BaseEmailProvider', () => {
	let provider: TestEmailProvider
	let logger: Logger

	beforeEach(() => {
		logger = createLogger()
		provider = new TestEmailProvider(logger)
	})

	describe('normalizeRecipients', () => {
		it('normalizes single email string to array', () => {
			const result = provider.callNormalizeRecipients('user@test.com')
			expect(result).toEqual(['user@test.com'])
		})

		it('normalizes array of emails', () => {
			const result = provider.callNormalizeRecipients([
				'user1@test.com',
				'user2@test.com'
			])
			expect(result).toEqual(['user1@test.com', 'user2@test.com'])
		})

		it('trims whitespace from emails', () => {
			const result = provider.callNormalizeRecipients([
				'  user1@test.com  ',
				'user2@test.com'
			])
			expect(result).toEqual(['user1@test.com', 'user2@test.com'])
		})

		it('filters out empty strings', () => {
			const result = provider.callNormalizeRecipients([
				'user@test.com',
				'',
				'   '
			])
			expect(result).toEqual(['user@test.com'])
		})
	})

	describe('ensureRecipients', () => {
		it('validates and returns valid email addresses', () => {
			const result = provider.callEnsureRecipients([
				'user@test.com',
				'admin@test.com'
			])
			expect(result).toEqual(['user@test.com', 'admin@test.com'])
		})

		it('throws EmailProviderError when no recipients provided', () => {
			expect(() => provider.callEnsureRecipients([])).toThrow(
				EmailProviderError
			)
			expect(() => provider.callEnsureRecipients('')).toThrow(
				'No recipients provided'
			)
		})

		it('throws EmailProviderError for invalid email format', () => {
			expect(() => provider.callEnsureRecipients(['invalid-email'])).toThrow(
				EmailProviderError
			)
			expect(() =>
				provider.callEnsureRecipients(['user@test.com', 'bad@'])
			).toThrow(/Invalid recipient emails/)
		})
	})

	describe('isValidEmail', () => {
		it('validates correct email formats', () => {
			expect(provider.callIsValidEmail('user@example.com')).toBe(true)
			expect(provider.callIsValidEmail('test.user+tag@sub.domain.com')).toBe(
				true
			)
		})

		it('rejects invalid email formats', () => {
			expect(provider.callIsValidEmail('invalid')).toBe(false)
			expect(provider.callIsValidEmail('user@')).toBe(false)
			expect(provider.callIsValidEmail('@domain.com')).toBe(false)
			expect(provider.callIsValidEmail('user @example.com')).toBe(false)
		})
	})

	describe('ensureText', () => {
		it('returns provided text when available', () => {
			const result = provider.callEnsureText('<p>Hello</p>', 'Hello plain')
			expect(result).toBe('Hello plain')
		})

		it('strips HTML tags when text not provided', () => {
			const result = provider.callEnsureText('<p>Hello <b>world</b></p>')
			expect(result).toBe('Hello world')
		})

		it('returns undefined when neither html nor text provided', () => {
			const result = provider.callEnsureText()
			expect(result).toBeUndefined()
		})

		it('collapses multiple spaces', () => {
			const result = provider.callEnsureText('<p>Hello    <br>   world</p>')
			expect(result).toBe('Hello world')
		})
	})

	describe('handleError', () => {
		it('logs error with provider name and context', () => {
			const error = new Error('Send failed')
			const context = { to: 'user@test.com', subject: 'Test' }

			provider.callHandleError(error, context)

			expect(logger.error).toHaveBeenCalledWith(
				{
					err: error,
					provider: 'test',
					context
				},
				'Email provider error'
			)
		})

		it('handles non-Error objects', () => {
			provider.callHandleError('string error')

			expect(logger.error).toHaveBeenCalledWith(
				expect.objectContaining({
					err: expect.any(Error),
					provider: 'test'
				}),
				'Email provider error'
			)
		})
	})
})
