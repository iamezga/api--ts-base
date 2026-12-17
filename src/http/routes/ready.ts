import { Request, Response } from 'express'
import { Db } from 'mongodb'
import { RedisClientType } from 'redis'
import { PrismaClient } from '@/generated/prisma/client'
import { databaseManager, Provider } from '@/infrastructure/databaseManager'
import { QUEUE_NAMES } from '@/infrastructure/queues'
import { queueManager } from '@/infrastructure/queueManager'
import { config } from '@/services/config'
import logger from '@/services/logger'

/**
 * Readiness probe handler. Unlike `/health` (liveness, dependency-free),
 * `/ready` verifies that every configured dependency actually answers:
 * each provider in `database.providers` is pinged and every queue backend
 * is checked through `QueuePort.ping()`.
 *
 * Results are cached for READINESS_CACHE_TTL_MS so orchestrator polls do
 * not hammer the databases, and each check is bounded by
 * READINESS_TIMEOUT_MS. Failure details are logged server-side only — the
 * response exposes per-dependency `ok`/`error` booleans, never internals.
 */

const READINESS_TIMEOUT_MS = 2000
const READINESS_CACHE_TTL_MS = 5000

type CheckStatus = 'ok' | 'error'
type ReadinessReport = {
	status: 'ready' | 'unavailable'
	checks: Record<string, CheckStatus>
	timestamp: string
}

let cachedReport: { expiresAt: number; report: ReadinessReport } | null = null

const withTimeout = <T>(promise: Promise<T>, label: string): Promise<T> =>
	Promise.race([
		promise,
		new Promise<never>((_resolve, reject) => {
			const timer = setTimeout(
				() => reject(new Error(`${label} timed out`)),
				READINESS_TIMEOUT_MS
			)
			timer.unref()
		})
	])

const pingProvider = async (provider: Provider): Promise<void> => {
	const client = databaseManager.get(provider)
	switch (provider) {
		case 'postgres':
			await (client as PrismaClient).$queryRaw`SELECT 1`
			return
		case 'mongo':
			await (client as Db).command({ ping: 1 })
			return
		case 'redis':
			await (client as RedisClientType).ping()
			return
	}
}

const runCheck = async (
	label: string,
	check: () => Promise<void>
): Promise<CheckStatus> => {
	try {
		await withTimeout(check(), label)
		return 'ok'
	} catch (error) {
		logger.warn({ error, check: label }, `Readiness check failed: ${label}`)
		return 'error'
	}
}

const buildReport = async (): Promise<ReadinessReport> => {
	const providers =
		(config.get('database.providers') as Provider[] | undefined) ?? []
	const entries = await Promise.all([
		...providers.map(async provider =>
			runCheck(`db:${provider}`, () => pingProvider(provider))
		),
		...QUEUE_NAMES.map(async name =>
			runCheck(`queue:${name}`, async () => {
				await queueManager.get(name).ping()
			})
		)
	])

	const labels = [
		...providers.map(provider => `db:${provider}`),
		...QUEUE_NAMES.map(name => `queue:${name}`)
	]
	const checks = Object.fromEntries(
		labels.map((label, i) => [label, entries[i]])
	)
	const allOk = entries.every(status => status === 'ok')

	return {
		status: allOk ? 'ready' : 'unavailable',
		checks,
		timestamp: new Date().toISOString()
	}
}

export const readyHandler = async (
	_req: Request,
	res: Response
): Promise<void> => {
	const now = Date.now()
	if (!cachedReport || cachedReport.expiresAt <= now) {
		cachedReport = {
			expiresAt: now + READINESS_CACHE_TTL_MS,
			report: await buildReport()
		}
	}

	const { report } = cachedReport
	res.status(report.status === 'ready' ? 200 : 503).json(report)
}

/** Test helper: clears the cached readiness report. */
export const __resetReadinessCacheForTests = (): void => {
	cachedReport = null
}
