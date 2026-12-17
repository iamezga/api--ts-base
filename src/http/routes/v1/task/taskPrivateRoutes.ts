import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const taskCreate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.task.create
)
const taskDelete = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.task.delete
)
const taskGet = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.task.get)
const taskList = applicationRegistry.getUseCase(STABLE_USE_CASE_IDS.task.list)
const taskUpdate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.task.update
)

router.get(
	'/',
	requestPayloadMiddleware({ params: false, body: false }),
	permissionMiddleware(taskList),
	validationMiddleware(taskList),
	useCaseMiddleware(taskList)
)

router.post(
	'/',
	requestPayloadMiddleware(),
	permissionMiddleware(taskCreate),
	validationMiddleware(taskCreate),
	useCaseMiddleware(taskCreate)
)

router.get(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false }),
	permissionMiddleware(taskGet),
	validationMiddleware(taskGet),
	useCaseMiddleware(taskGet)
)

router.patch(
	'/:id',
	requestPayloadMiddleware(),
	permissionMiddleware(taskUpdate),
	validationMiddleware(taskUpdate),
	useCaseMiddleware(taskUpdate)
)

router.delete(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false }),
	permissionMiddleware(taskDelete),
	validationMiddleware(taskDelete),
	useCaseMiddleware(taskDelete)
)

export { router as taskPrivateRoutes }
