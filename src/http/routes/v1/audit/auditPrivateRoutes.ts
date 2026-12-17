import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const auditGet = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.audit.get)
const auditList = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.audit.list)

router.get(
	'/',
	requestPayloadMiddleware(),
	validationMiddleware(auditList),
	permissionMiddleware(auditList),
	useCaseMiddleware(auditList)
)

router.get(
	'/:id',
	requestPayloadMiddleware(),
	validationMiddleware(auditGet),
	permissionMiddleware(auditGet),
	useCaseMiddleware(auditGet)
)

export { router as auditPrivateRoutes }
