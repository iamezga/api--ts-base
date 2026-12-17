import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const userCreate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.user.create
)
const userDelete = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.user.delete
)
const userGet = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.user.get)
const userList = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.user.list)
const userUpdate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.user.update
)

router.get(
	'/',
	requestPayloadMiddleware({ params: false, body: false }),
	validationMiddleware(userList),
	permissionMiddleware(userList),
	useCaseMiddleware(userList)
)

router.post(
	'/',
	requestPayloadMiddleware(),
	validationMiddleware(userCreate),
	permissionMiddleware(userCreate),
	useCaseMiddleware(userCreate)
)

router.get(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false }),
	validationMiddleware(userGet),
	permissionMiddleware(userGet),
	useCaseMiddleware(userGet)
)

router.patch(
	'/:id',
	requestPayloadMiddleware(),
	validationMiddleware(userUpdate),
	permissionMiddleware(userUpdate),
	useCaseMiddleware(userUpdate)
)

router.delete(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false }),
	validationMiddleware(userDelete),
	permissionMiddleware(userDelete),
	useCaseMiddleware(userDelete)
)

export { router as userPrivateRoutes }
