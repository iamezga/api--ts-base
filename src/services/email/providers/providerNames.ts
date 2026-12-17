/**
 * Canonical email provider names.
 *
 * Imported by config and the email provider registry so validation and runtime
 * resolution share the same closed set.
 */
export const EMAIL_PROVIDER_NAMES = ['log', 'nodemailer'] as const

export type EmailProviderName = (typeof EMAIL_PROVIDER_NAMES)[number]
