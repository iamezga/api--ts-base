import { AppError, HttpStatusCode } from '@/errors'
import { config } from '@/services/config'

/**
 * Validates cross-field application configuration at startup.
 * Ensures consistency between related config values.
 *
 * This validation runs before infrastructure initialization
 * to catch configuration errors early (fail-fast).
 *
 * @throws {AppError} If any configuration constraint is violated.
 */
export function validateConfig() {
	//| PROVIDERS
	const auditProvider = config.get('audit.provider')
	const dbProviders = config.get('database.providers')

	if (!dbProviders.includes(auditProvider)) {
		throw new AppError(
			`audit.provider="${auditProvider}" not in database.providers`,
			HttpStatusCode.INTERNAL_SERVER_ERROR
		)
	}

	// Binding eligibility (whether a repository implementation exists for
	// audit.provider) is enforced by repositoryManager at container init —
	// manifests are the single source of truth, no hardcoded provider lists here.

	//| JWT
	const jwtSecret = config.get('jwt.secret')
	const jwtExpiresIn = config.get('jwt.expiresIn')
	if (!jwtSecret || !jwtExpiresIn) {
		throw new AppError(
			'jwt.secret and jwt.expiresIn must be configured',
			HttpStatusCode.INTERNAL_SERVER_ERROR
		)
	}

	//| PRODUCTION HARDENING
	// Fail fast when running in production with credentials that are only
	// acceptable for local development. These values are committed to the
	// repo via .env.example, so a deploy that copies them verbatim would
	// sign tokens with a public secret and reflect any CORS origin.
	if (config.get('env') === 'production') {
		const PLACEHOLDER_SECRETS = new Set([
			'my_super_secret',
			'secret',
			'changeme',
			'password',
			'jwt_secret'
		])
		if (PLACEHOLDER_SECRETS.has(jwtSecret) || jwtSecret.length < 32) {
			throw new AppError(
				'jwt.secret must be a real secret in production (>= 32 chars, not a placeholder). Generate one with `openssl rand -hex 32`.',
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}

		if (config.get('express.corsOrigin') === '*') {
			throw new AppError(
				"express.corsOrigin='*' is not allowed in production: with credentials enabled it reflects any origin. Set EXPRESS_CORS_ORIGIN to your frontend origin.",
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}
	}
}
