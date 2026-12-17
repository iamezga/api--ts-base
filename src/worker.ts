import { getContainer } from '@/core/dependencyContainer'
import { validateConfig } from '@/core/configValidator'
import { jobScriptFactory } from '@/core/jobScriptFactory'
import { useCaseFactory } from '@/core/useCaseFactory'
import { infrastructureManager } from '@/infrastructure'
import { QUEUE_NAMES, QueueName } from '@/infrastructure/queues'
import { resolveQueueProviderEntry } from '@/infrastructure/queueProviders/registry'
import { WorkerPort } from '@/types/queue/QueuePort'
import { Job as AppJob } from '@/lib/Job'
import { applicationRegistry } from '@/modules/applicationManifest'
import logger from '@/services/logger'
import { AppError } from './errors'
import { createShutdownHandler } from './lib/gracefulShutdown'
import { config } from './services/config'
import { JobMetaInterface } from './types/job/JobMetaInterface'
import { AnyJobPayload } from './types/jobScript/JobPayload'

function getErrorInfo(error: unknown): { message: string; stack?: string } {
	if (error instanceof Error) {
		return { message: error.message, stack: error.stack }
	}
	return { message: String(error) }
}

async function main() {
	const queueNames = process.argv.slice(2) as QueueName[]

	if (queueNames.length === 0) {
		throw new AppError(
			`No queue names provided. Please provide one or more of: ${QUEUE_NAMES.join(
				', '
			)}`,
			500
		)
	}

	for (const name of queueNames) {
		if (!QUEUE_NAMES.includes(name)) {
			throw new AppError(
				`Invalid queue name: "${name}". Valid names are: ${QUEUE_NAMES.join(
					', '
				)}`,
				500
			)
		}
	}

	validateConfig()
	await infrastructureManager.initialize()
	logger.info('Worker providers initialized.')

	const container = getContainer()
	logger.info('Worker container initialized.')

	/**
	 * This setup allows a single worker process to listen to multiple queues.
	 * Each queue gets its own `Worker` instance, but they all run within this
	 * single Node.js process. This is an efficient way to handle several
	 * low-to-medium traffic queues without the overhead of running a separate
	 * process for each one.
	 * For high-traffic queues that require dedicated resources, a separate,
	 * specialized worker process can still be launched (e.g., `npm run worker high-traffic-queue`).
	 * To instance multiples Workers only add the names of each queue.
	 * `npm run worker emails notifications`
	 */
	const workers: WorkerPort[] = []
	const queueProviderEntry = resolveQueueProviderEntry(config)

	for (const queueName of queueNames) {
		const worker = queueProviderEntry.createWorker<AnyJobPayload>(
			config,
			queueName,
			async job => {
				// The payload should define what type of job this is.
				// This allows the worker to be a generic "job router".
				const jobPayload = job.data
				const { jobType } = jobPayload

				logger.debug(
					{ jobType, jobId: job.id, queue: worker.name },
					`Processing job: ${job.name}`
				)

				switch (jobType) {
					case 'useCase': {
						let descriptor
						try {
							descriptor = applicationRegistry.getUseCase(jobPayload.useCaseId)
						} catch {
							throw new AppError(
								`Unknown use-case identifier: "${jobPayload.useCaseId}"`,
								500
							)
						}
						const useCaseId = descriptor.id
						const { jobData } = jobPayload
						try {
							const appJob = new AppJob({
								// Use the propagated correlation ID
								id: jobData.id || job.id || 'unknown-job-id',
								attempts: job.attemptsMade,
								meta: {
									...(jobData.meta as JobMetaInterface),
									executionSource: 'worker',
									initiatedBy: jobData.user ? 'user' : 'system'
								},
								user: jobData.user,
								logger: logger.child({ jobId: job.id, useCase: useCaseId })
							})
							appJob.setData(jobData.payload)

							const useCase = useCaseFactory(useCaseId, { container })
							const result = await useCase.run(appJob)
							logger.debug(
								{ useCaseId, jobId: job.id },
								`Job completed successfully.`
							)
							return result
						} catch (error: unknown) {
							const errorInfo = getErrorInfo(error)
							logger.error(
								{
									useCaseId,
									jobId: job.id,
									error: errorInfo.message,
									stack: errorInfo.stack
								},
								`Job failed: ${useCaseId}`
							)
							throw error // Re-throw to let BullMQ handle the job failure.
						}
					}

					case 'jobScript': {
						const { scriptName, jobData } = jobPayload
						try {
							const script = jobScriptFactory(scriptName, { container })
							return await script.run(jobData, {
								container,
								logger: logger.child({ jobId: job.id, script: scriptName }),
								jobId: job.id
							})
						} catch (error: unknown) {
							const errorInfo = getErrorInfo(error)
							logger.error(
								{
									scriptName,
									jobId: job.id,
									error: errorInfo.message,
									stack: errorInfo.stack
								},
								`Job script failed: ${scriptName}`
							)
							throw error
						}
					}

					default:
						throw new AppError(`Unknown job type: ${jobType}`, 500)
				}
			}
		)
		workers.push(worker)
	}

	const shutdown = createShutdownHandler({
		logger,
		stopAccepting: async () => {
			await Promise.all(workers.map(w => w.close()))
		},
		teardown: () => infrastructureManager.shutdown()
	})

	process.on('SIGTERM', () => shutdown('SIGTERM'))
	process.on('SIGINT', () => shutdown('SIGINT'))

	for (const worker of workers) {
		worker.on('error', err =>
			logger.error(
				{ error: err, queue: worker.name },
				'Worker encountered an unhandled error'
			)
		)
	}

	logger.info(
		`Worker listening for jobs on queues: "${queueNames.join('", "')}"`
	)
}

main().catch(async err => {
	logger.error({ error: err }, 'Worker failed to start')
	await infrastructureManager.shutdown() // Disconnect databases
	process.exit(1)
})
