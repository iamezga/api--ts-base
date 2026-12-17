import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const permissionGet = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.permission.get
)
const permissionList = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.permission.list
)

router.get(
	'/',
	requestPayloadMiddleware({ params: false, body: false, files: false }),
	permissionMiddleware(permissionList),
	validationMiddleware(permissionList),
	useCaseMiddleware(permissionList)
)

router.get(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false, files: false }),
	permissionMiddleware(permissionGet),
	validationMiddleware(permissionGet),
	useCaseMiddleware(permissionGet)
)

export { router as permissionPrivateRoutes }
