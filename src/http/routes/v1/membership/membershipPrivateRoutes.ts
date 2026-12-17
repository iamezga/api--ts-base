import { permissionMiddleware } from '@/http/middlewares/permissionMiddleware'
import { requestPayloadMiddleware } from '@/http/middlewares/requestPayloadMiddleware'
import { useCaseMiddleware } from '@/http/middlewares/useCaseMiddleware'
import { validationMiddleware } from '@/http/middlewares/validationMiddleware'
import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { applicationRegistry } from '@/modules/applicationManifest'
import { Router } from 'express'

const router = Router()

const membershipCreate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.membership.create
)
const membershipGet = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.membership.get
)
const membershipList = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.membership.list
)
const membershipSelect = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.membership.select
)
const membershipUpdate = applicationRegistry.getUseCase(
	STABLE_USE_CASE_IDS.membership.update
)

router.get(
	'/',
	requestPayloadMiddleware({ params: false, body: false }),
	validationMiddleware(membershipList),
	permissionMiddleware(membershipList),
	useCaseMiddleware(membershipList)
)

router.post(
	'/',
	requestPayloadMiddleware(),
	validationMiddleware(membershipCreate),
	permissionMiddleware(membershipCreate),
	useCaseMiddleware(membershipCreate)
)

router.get(
	'/:id',
	requestPayloadMiddleware({ body: false, query: false }),
	validationMiddleware(membershipGet),
	permissionMiddleware(membershipGet),
	useCaseMiddleware(membershipGet)
)

router.patch(
	'/:id',
	requestPayloadMiddleware({ query: false, files: false }),
	(req, res, next) => {
		const job = res.locals.job
		job.setData({ ...job.getData(), id: req.params.id })
		next()
	},
	validationMiddleware(membershipUpdate),
	permissionMiddleware(membershipUpdate),
	useCaseMiddleware(membershipUpdate)
)

// Switching the active membership is a session operation, not a tenant
// feature — users must always be able to leave an organization whose
// access is limited.
router.get(
	'/select/:id',
	requestPayloadMiddleware(),
	validationMiddleware(membershipSelect),
	permissionMiddleware(membershipSelect),
	useCaseMiddleware(membershipSelect)
)

export { router as membershipPrivateRoutes }
