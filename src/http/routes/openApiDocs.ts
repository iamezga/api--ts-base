import { config } from '@/services/config'
import { apiReference } from '@scalar/express-api-reference'
import { Express } from 'express'
import { buildOpenApiDocument } from '../openapi/openApiSpec'
import { API_VERSIONS } from './versions'

/**
 * Mounts the OpenAPI documents and the Scalar API reference (non-production
 * only). With multiple versions, Scalar renders a source selector so users
 * can switch between `/api/v1/openapi.json`, `/api/v2/openapi.json`, etc.
 *
 * @param app - Express application instance.
 */
export const initOpenApiDocs = (app: Express) => {
	if (config.get('env') === 'production') return

	for (const version of API_VERSIONS) {
		const openApiDocument = buildOpenApiDocument(version)
		app.get(`/api/${version}/openapi.json`, (_req, res) => {
			res.json(openApiDocument)
		})
	}

	// Scalar renders via an inline module script + CDN bundle; helmet's
	// default CSP would block both. Dev-only route, so drop the header.
	app.use('/docs', (_req, res, next) => {
		res.removeHeader('Content-Security-Policy')
		next()
	})
	app.use(
		'/docs',
		apiReference({
			pageTitle: `${config.get('appName')} API Reference`,
			persistAuth: true,
			sources: API_VERSIONS.map((version, index) => ({
				url: `/api/${version}/openapi.json`,
				title: `API ${version.toUpperCase()}`,
				slug: version,
				default: index === 0
			})),
			authentication: {
				preferredSecurityScheme: 'bearerAuth'
			},
			// NOTE: hook functions are serialized verbatim into the page, so they
			// must be self-contained (no imports/closures).
			onResponseReceived: async ({
				response,
				request
			}: {
				response: Response
				request: Request
			}) => {
				try {
					if (response.status === 200 && request.url.includes('/auth/login')) {
						const body = (await response.clone().json()) as {
							data?: { token?: unknown }
						}
						const token = body?.data?.token
						if (typeof token === 'string' && token) {
							localStorage.setItem('api-docs-token', token)
						}
					}
				} catch {
					// ignore malformed responses
				}
			},
			onRequestBuilt: ({ request }: { request: Request }) => {
				try {
					const token = localStorage.getItem('api-docs-token')
					if (
						token &&
						request.url.includes('/api/') &&
						!request.headers.get('Authorization')
					) {
						request.headers.set('Authorization', `Bearer ${token}`)
					}
				} catch {
					// localStorage unavailable
				}
			}
		})
	)
}
