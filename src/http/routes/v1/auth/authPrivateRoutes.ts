import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const authLogout = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.logout
)
const authMe = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.auth.me)
const authPasswordChange = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.passwordChange
)
const authProfileUpdate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.profileUpdate
)
const authSessionList = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.sessionList
)
const authSessionRevoke = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.sessionRevoke
)
const authSessionRevokeOthers = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.auth.sessionRevokeOthers
)

router.get('/me', validationMiddleware(authMe), useCaseMiddleware(authMe))

router.post(
	'/logout',
	validationMiddleware(authLogout),
	useCaseMiddleware(authLogout)
)

router.post(
	'/password/change',
	requestPayloadMiddleware(),
	validationMiddleware(authPasswordChange),
	useCaseMiddleware(authPasswordChange)
)

router.patch(
	'/profile',
	requestPayloadMiddleware(),
	validationMiddleware(authProfileUpdate),
	useCaseMiddleware(authProfileUpdate)
)

router.get(
	'/sessions',
	requestPayloadMiddleware({ params: false, body: false }),
	validationMiddleware(authSessionList),
	useCaseMiddleware(authSessionList)
)

router.post(
	'/sessions/revoke',
	requestPayloadMiddleware(),
	validationMiddleware(authSessionRevoke),
	useCaseMiddleware(authSessionRevoke)
)

router.post(
	'/sessions/revoke-others',
	requestPayloadMiddleware({ params: false, body: false }),
	validationMiddleware(authSessionRevokeOthers),
	useCaseMiddleware(authSessionRevokeOthers)
)

export { router as authPrivateRoutes }
