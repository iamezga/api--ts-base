import { Config } from '@/services/config'
import { EmailService } from '@/services/email/EmailService'
import { InMemoryEmailTemplateRegistry } from '@/services/email/EmailTemplateRegistry'
import { resolveEmailProvider } from '@/services/email/providers/registry'
import { defaultEmailTemplates } from '@/services/email/templates'
import { Logger } from 'pino'

/**
 * Builds an {@link EmailService} from application config: selects the email
 * provider (`nodemailer` or `log`), registers the default templates and
 * returns a fully wired service instance.
 * @param config The application configuration object.
 * @param logger The logger instance to use for the email service.
 * @returns A fully configured {@link EmailService} instance.
 */
export const buildEmailService = (
	config: Config,
	logger: Logger
): EmailService => {
	const baseLogger = logger.child({ service: 'email' })
	const providerName = config.get('email.provider') as string
	const provider = resolveEmailProvider(
		config,
		baseLogger.child({ provider: providerName })
	)

	const registry = new InMemoryEmailTemplateRegistry()
	defaultEmailTemplates.forEach(template => registry.register(template))

	return new EmailService(provider, baseLogger, registry)
}
