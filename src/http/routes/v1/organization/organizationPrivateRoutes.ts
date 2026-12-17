import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const organizationCreate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.organization.create
)
const organizationGet = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.organization.get
)
const organizationList = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.organization.list
)
const organizationMine = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.organization.mine
)
const organizationUpdate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.organization.update
)

router.get(
	'/',
	requestPayloadMiddleware({ params: false, body: false }),
	validationMiddleware(organizationList),
	permissionMiddleware(organizationList),
	useCaseMiddleware(organizationList)
)

// User-capability routes: no permissionMiddleware (the use cases declare no
// permission). `/mine` is the self-service "my organizations" view and must
// work in any context.
// NOTE: `/mine` must stay registered before `/:id` or the param route wins.
router.get(
	'/mine',
	requestPayloadMiddleware({ params: false, body: false }),
	validationMiddleware(organizationMine),
	useCaseMiddleware(organizationMine)
)

router.post(
	'/',
	requestPayloadMiddleware(),
	validationMiddleware(organizationCreate),
	useCaseMiddleware(organizationCreate)
)

router.get(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false }),
	validationMiddleware(organizationGet),
	permissionMiddleware(organizationGet),
	useCaseMiddleware(organizationGet)
)

router.patch(
	'/:id',
	requestPayloadMiddleware(),
	validationMiddleware(organizationUpdate),
	permissionMiddleware(organizationUpdate),
	useCaseMiddleware(organizationUpdate)
)

export { router as organizationPrivateRoutes }
