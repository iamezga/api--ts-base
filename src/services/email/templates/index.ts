import { EmailTemplate } from '@/types/services'
import { passwordResetConfirmationEmailTemplate } from './passwordResetConfirmationTemplate'
import { passwordResetEmailTemplate } from './passwordResetTemplate'

export const defaultEmailTemplates: EmailTemplate[] = [
	passwordResetEmailTemplate,
	passwordResetConfirmationEmailTemplate
]

export { passwordResetConfirmationEmailTemplate, passwordResetEmailTemplate }
