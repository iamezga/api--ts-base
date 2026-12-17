import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const roleGet = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.role.get)
const roleList = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.role.list)

router.get(
	'/',
	requestPayloadMiddleware({ params: false, body: false }),
	validationMiddleware(roleList),
	permissionMiddleware(roleList),
	useCaseMiddleware(roleList)
)

router.get(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false }),
	validationMiddleware(roleGet),
	permissionMiddleware(roleGet),
	useCaseMiddleware(roleGet)
)

export { router as rolePrivateRoutes }
