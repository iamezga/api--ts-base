import { BadRequestError, NotFoundError } from '@/errors'
import {
	EmailTemplate,
	EmailTemplateRegistry,
	RenderedEmailTemplate
} from '@/types/services'

/** Escapes HTML-significant characters in an interpolated template value. */
const escapeHtml = (value: string): string =>
	value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')

export class InMemoryEmailTemplateRegistry implements EmailTemplateRegistry {
	private readonly templates = new Map<string, EmailTemplate>()

	get(id: string): EmailTemplate {
		const template = this.templates.get(id)
		if (!template) throw new NotFoundError(`Email template not found: ${id}`)
		return template
	}

	register(template: EmailTemplate): void {
		this.templates.set(template.id, template)
	}

	has(id: string): boolean {
		return this.templates.has(id)
	}

	getAll(): EmailTemplate[] {
		return Array.from(this.templates.values())
	}

	getByCategory(category: string): EmailTemplate[] {
		return this.getAll().filter(t => t.category === category)
	}

	validateData(templateId: string, data: Record<string, unknown>): void {
		const template = this.get(templateId)
		const required = template.requiredVariables || []
		const missing = required.filter(
			v => data[v] === undefined || data[v] === null
		)
		if (missing.length) {
			throw new BadRequestError(
				`Missing required variables for template '${templateId}': ${missing.join(
					', '
				)}`
			)
		}
	}

	render(
		templateId: string,
		data: Record<string, unknown>
	): RenderedEmailTemplate {
		const template = this.get(templateId)
		this.validateData(templateId, data)

		const subject = this.renderString(template.subject, data)
		// HTML output escapes interpolated values — template data is untrusted
		// user content and must never inject markup into the email body.
		const html = this.renderString(template.html, data, true)
		const textBase = template.text
			? template.text
			: this.stripHtml(template.html)
		const text = this.renderString(textBase, data)

		return {
			subject,
			html,
			text,
			templateId,
			renderedAt: new Date()
		}
	}

	private renderString(
		template: string,
		data: Record<string, unknown>,
		escapeValues = false
	): string {
		return template.replace(/{{\s*([\w.]+)\s*}}/g, (_match, key) => {
			const value = this.resolvePath(data, key)
			if (value === undefined || value === null) return ''
			const stringValue = String(value)
			return escapeValues ? escapeHtml(stringValue) : stringValue
		})
	}

	private resolvePath(obj: Record<string, unknown>, path: string): unknown {
		return path.split('.').reduce<unknown>((acc, part) => {
			if (acc && typeof acc === 'object') {
				return (acc as Record<string, unknown>)[part]
			}
			return undefined
		}, obj)
	}

	private stripHtml(html: string): string {
		return html
			.replace(/<[^>]*>/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
	}
}
