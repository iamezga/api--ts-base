import { StableUseCaseId } from '@/core/registry'
import { AppError, HttpStatusCode } from '@/errors'
import { QueueName } from '@/infrastructure/queues'
import { QueueManager } from '@/infrastructure/queueManager'
import { JobScriptKeys } from '@/jobScripts'
import { applicationRegistry } from '@/modules/applicationManifest'
import { JobInterface } from '@/types/job/JobInterface'
import {
	AnyJobPayload,
	JobScriptJobPayload,
	UseCaseJobPayload
} from '@/types/jobScript/JobPayload'
import { JobServiceInterface } from '@/types/jobService/JobServiceInterface'
import { DispatchOptions } from '@/types/queue/QueuePort'

export class JobService implements JobServiceInterface {
	constructor(private queueManager: QueueManager) {}

	/**
	 * Dispatches a job to a specific queue to be processed by a worker.
	 * @param {QueueName} queueName The name of the queue to add the job to.
	 * @param {string} jobName The name of the job, used by the worker to identify the task.
	 * @param {AnyJobPayload} payload The data required for the job to be executed.
	 * @param {DispatchOptions} [options] Optional provider-neutral job options.
	 */
	public async dispatch(
		queueName: QueueName,
		jobName: string,
		payload: AnyJobPayload,
		options?: DispatchOptions
	): Promise<void> {
		const queue = this.queueManager.get(queueName)
		// The service's only responsibility is to add a job to the queue.
		// It does not know or care about the payload's structure.
		await queue.add(jobName, payload, options)
	}

	/**
	 * Serializes the job's id, payload, meta and user into a `useCase` payload
	 * and enqueues it. Throws if `useCaseId` is not registered.
	 *
	 * @param queueName - Target queue.
	 * @param useCaseId - Stable ID of the use case the worker must resolve.
	 * @param job - Job whose data/meta/user are serialized into the payload.
	 * @param options - Optional provider-neutral job options.
	 */
	dispatchUseCase(
		queueName: QueueName,
		useCaseId: StableUseCaseId,
		job: JobInterface,
		options: DispatchOptions = {}
	) {
		try {
			applicationRegistry.getUseCase(useCaseId)
		} catch {
			throw new AppError(
				`Unknown use-case identifier: "${useCaseId}"`,
				HttpStatusCode.INTERNAL_SERVER_ERROR
			)
		}
		const payload: UseCaseJobPayload = {
			payloadVersion: 1,
			jobType: 'useCase',
			useCaseId,
			jobData: {
				id: job.getId(),
				payload: job.getData(),
				meta: job.getMeta(),
				user: job.getPublicUser() ? job.getUser() : undefined
			}
		}
		return this.dispatch(queueName, useCaseId, payload, options)
	}

	/**
	 * Serializes the job's id and data into a `jobScript` payload and enqueues it.
	 *
	 * @param queueName - Target queue.
	 * @param scriptName - Key of the job script the worker must resolve.
	 * @param job - Job whose id/data are serialized into the payload.
	 * @param options - Optional provider-neutral job options.
	 */
	dispatchJobScript(
		queueName: QueueName,
		scriptName: JobScriptKeys,
		job: JobInterface,
		options: DispatchOptions = {}
	) {
		const payload: JobScriptJobPayload = {
			id: job.getId(),
			jobType: 'jobScript',
			scriptName,
			jobData: job.getData()
		}
		return this.dispatch(queueName, scriptName, payload, options)
	}
}
