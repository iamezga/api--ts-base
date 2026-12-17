import {
	RATE_LIMITS,
	rateLimiterMiddleware
} from '@/http/middlewares/rateLimiterMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const authLogin = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.auth.login)
const authPasswordRecoveryRequest = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.passwordRecoveryRequest
)
const authPasswordRecoveryVerify = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.passwordRecoveryVerify
)
const authPasswordReset = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.passwordReset
)
const authRefresh = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.refresh
)

router.post(
	'/login',
	requestPayloadMiddleware(),
	rateLimiterMiddleware(RATE_LIMITS.authLogin),
	validationMiddleware(authLogin),
	useCaseMiddleware(authLogin)
)
router.post(
	'/password-recovery/request',
	requestPayloadMiddleware(),
	rateLimiterMiddleware(RATE_LIMITS.authStrict),
	validationMiddleware(authPasswordRecoveryRequest),
	useCaseMiddleware(authPasswordRecoveryRequest)
)
router.post(
	'/password-recovery/verify',
	requestPayloadMiddleware(),
	rateLimiterMiddleware(RATE_LIMITS.authVerify),
	validationMiddleware(authPasswordRecoveryVerify),
	useCaseMiddleware(authPasswordRecoveryVerify)
)
router.post(
	'/refresh',
	requestPayloadMiddleware(),
	rateLimiterMiddleware(RATE_LIMITS.authVerify),
	validationMiddleware(authRefresh),
	useCaseMiddleware(authRefresh)
)
router.post(
	'/password-recovery/reset',
	requestPayloadMiddleware(),
	rateLimiterMiddleware(RATE_LIMITS.authStrict),
	validationMiddleware(authPasswordReset),
	useCaseMiddleware(authPasswordReset)
)

export { router as authPublicRoutes }
