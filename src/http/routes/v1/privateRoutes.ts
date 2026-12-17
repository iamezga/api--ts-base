import { authLoggerMiddleware } from '@/http/middlewares/authLoggerMiddleware'
import { authMiddleware } from '@/http/middlewares/authMiddleware'
import {
	RATE_LIMITS,
	rateLimiterMiddleware
} from '@/http/middlewares/rateLimiterMiddleware'
import { Router } from 'express'
import { auditPrivateRoutes } from './audit'
import { authPrivateRoutes } from './auth'
import { membershipPrivateRoutes } from './membership'
import { modulePrivateRoutes } from './module'
import { organizationPrivateRoutes } from './organization'
import { permissionPrivateRoutes } from './permission'
import { rolePrivateRoutes } from './role'
import { taskPrivateRoutes } from './task'
import { userPrivateRoutes } from './user'

const router = Router()

router.use(
	authMiddleware,
	authLoggerMiddleware,
	rateLimiterMiddleware(RATE_LIMITS.private)
)

router.use('/auth', authPrivateRoutes)
router.use('/user', userPrivateRoutes)
router.use('/membership', membershipPrivateRoutes)
router.use('/module', modulePrivateRoutes)
router.use('/organization', organizationPrivateRoutes)
router.use('/permission', permissionPrivateRoutes)
router.use('/role', rolePrivateRoutes)
router.use('/task', taskPrivateRoutes)
router.use('/audit', auditPrivateRoutes)

export { router as privateRoutes }
