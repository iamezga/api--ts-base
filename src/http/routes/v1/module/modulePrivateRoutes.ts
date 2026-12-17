import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const moduleGet = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.module.get)
const moduleList = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.module.list
)

router.get(
	'/',
	requestPayloadMiddleware({ params: false, body: false, files: false }),
	permissionMiddleware(moduleList),
	validationMiddleware(moduleList),
	useCaseMiddleware(moduleList)
)

router.get(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false, files: false }),
	permissionMiddleware(moduleGet),
	validationMiddleware(moduleGet),
	useCaseMiddleware(moduleGet)
)

export { router as modulePrivateRoutes }
