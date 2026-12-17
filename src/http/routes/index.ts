import { NotFoundError } from '@/errors'
import { Express, Router } from 'express'
import { initDevEmailTemplateRoutes } from './devEmailTemplates'
import { initOpenApiDocs } from './openApiDocs'
import { v1 } from './v1'
import { API_VERSIONS, ApiVersion } from './versions'

const versionRouters: Record<ApiVersion, Router> = { v1 }

/**
 * Mounts all API routes on the Express app: versioned routers under
 * `/api/{version}`, the OpenAPI document and interactive docs
 * (non-production only), and a `NotFoundError` fallback for unmatched routes.
 *
 * @param app - Express application instance.
 */
export const initRoutes = (app: Express) => {
	initOpenApiDocs(app)
	initDevEmailTemplateRoutes(app)

	for (const version of API_VERSIONS) {
		app.use(`/api/${version}`, versionRouters[version])
	}

	app.use((_req, _res) => {
		throw new NotFoundError('Route not found')
	})
}
