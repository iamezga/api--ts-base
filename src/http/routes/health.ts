import { Request, Response } from 'express'

/**
 * Liveness probe handler. Returns a minimal payload with process uptime so
 * load balancers and orchestrators can verify the API process is responding.
 * Intentionally does not touch databases or queues — use a readiness probe
 * for dependency checks.
 *
 * @param _req - Express request object (unused).
 * @param res - Express response object.
 */
export const healthHandler = (_req: Request, res: Response): void => {
	res.status(200).json({
		status: 'ok',
		uptime: process.uptime(),
		timestamp: new Date().toISOString()
	})
}
