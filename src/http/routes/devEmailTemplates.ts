import { getContainer } from '@/core/dependencyContainer'
import { BadRequestError } from '@/errors'
import { config } from '@/services/config'
import { EmailTemplateRegistry } from '@/types/services'
import { Express, Request, Response } from 'express'

/**
 * Resolves the email template registry from the dependency container.
 * Only reachable in non-production (see {@link initDevEmailTemplateRoutes}).
 */
const getRegistry = (): EmailTemplateRegistry =>
	getContainer().services.emailService.getTemplateRegistry()

/**
 * Lists registered email templates with their variable contracts — useful
 * for discovering template IDs and required variables without reading code.
 */
export const listEmailTemplatesHandler = (
	_req: Request,
	res: Response
): void => {
	const templates = getRegistry()
		.getAll()
		.map(template => ({
			id: template.id,
			name: template.name,
			category: template.category,
			subject: template.subject,
			requiredVariables: template.requiredVariables,
			optionalVariables: template.optionalVariables
		}))
	res.status(200).json({ templates })
}

/**
 * Renders an email template with caller-supplied data without sending it.
 * Data is passed as a JSON-encoded `data` query param, e.g.
 * `GET /dev/email-templates/welcome-email?data={"firstName":"Ana"}`.
 * Missing required variables surface as BadRequestError via the registry.
 */
export const previewEmailTemplateHandler = (
	req: Request,
	res: Response
): void => {
	const templateId = Array.isArray(req.params.id)
		? req.params.id[0]
		: req.params.id

	let data: Record<string, unknown> = {}
	const rawData = req.query.data
	if (Array.isArray(rawData)) {
		throw new BadRequestError('`data` must be a single JSON string')
	}
	if (typeof rawData === 'string' && rawData.length > 0) {
		try {
			data = JSON.parse(rawData) as Record<string, unknown>
		} catch {
			throw new BadRequestError('Invalid JSON in `data` query parameter')
		}
		if (typeof data !== 'object' || data === null || Array.isArray(data)) {
			throw new BadRequestError('`data` must be a JSON object')
		}
	}

	const rendered = getRegistry().render(templateId, data)
	res.status(200).json({ data: rendered })
}

/**
 * Mounts the email-template preview routes — non-production only.
 * Lets developers inspect rendered subjects/html/text without sending email.
 *
 * @param app - Express application instance.
 */
export const initDevEmailTemplateRoutes = (app: Express): void => {
	if (config.get('env') === 'production') return

	app.get('/dev/email-templates', listEmailTemplatesHandler)
	app.get('/dev/email-templates/:id', previewEmailTemplateHandler)
}
