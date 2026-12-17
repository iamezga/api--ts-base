import type { Logger } from 'pino'

import { AppError, HttpStatusCode } from '@/errors'
import type { Config } from '@/services/config'
import type { EmailProvider } from '@/types/services'
import { LogEmailProvider } from './LogEmailProvider'
import { NodemailerConfig, NodemailerProvider } from './NodemailerProvider'
import type { EmailProviderName } from './providerNames'
import { EMAIL_PROVIDER_NAMES } from './providerNames'

export type EmailProviderRegistryEntry = (
	config: Config,
	logger: Logger
) => EmailProvider

export const emailProviderRegistry = {
	log: (_config: Config, logger: Logger) => new LogEmailProvider(logger),
	nodemailer: (config: Config, logger: Logger) => {
		const emailConfig = config.get('email')

		return new NodemailerProvider(
			{
				host: emailConfig.nodemailer.host,
				port: emailConfig.nodemailer.port,
				secure: emailConfig.nodemailer.secure,
				auth: {
					user: emailConfig.nodemailer.auth.user,
					pass: emailConfig.nodemailer.auth.pass
				},
				from: emailConfig.nodemailer.from
			} satisfies NodemailerConfig,
			logger
		)
	}
} as const satisfies Record<EmailProviderName, EmailProviderRegistryEntry>

export function resolveEmailProvider(
	config: Config,
	logger: Logger
): EmailProvider {
	const providerName = config.get('email.provider') as EmailProviderName
	const factory = emailProviderRegistry[providerName]

	if (!factory) {
		throw new AppError(
			`Unknown email provider "${providerName}". Available providers: ${EMAIL_PROVIDER_NAMES.join(', ')}`,
			HttpStatusCode.INTERNAL_SERVER_ERROR
		)
	}

	return factory(config, logger)
}
