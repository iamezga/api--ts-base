import { STABLE_USE_CASE_IDS } from '@/core/registry'
import { Job } from '@/lib/Job'
import { SagaInstance, SagaStep } from '@/modules/saga/entities/Saga'
import { PASSWORD_RESET_STEP_NAMES, SAGA_TYPES } from '@/modules/saga/sagaTypes'
import {
	JobScriptContext,
	JobScriptInterface,
	JobScriptPayload
} from '@/types/jobScript/JobScriptInterface'

const DEFAULT_STALE_AFTER_MS = 60_000
const DEFAULT_LIMIT = 50
const MAX_ATTEMPTS = 5

const getStringField = (
	value: SagaInstance['context'] | SagaStep['payload'] | undefined,
	key: string
): string | null => {
	if (
		value !== null &&
		typeof value === 'object' &&
		!Array.isArray(value) &&
		typeof value[key] === 'string'
	) {
		return value[key] as string
	}
	return null
}

export class SagaReconcileJob implements JobScriptInterface {
	public async run(
		payload: JobScriptPayload,
		context: JobScriptContext
	): Promise<unknown> {
		const { container, logger } = context
		const olderThanMs =
			typeof payload.olderThanMs === 'number'
				? payload.olderThanMs
				: DEFAULT_STALE_AFTER_MS
		const limit =
			typeof payload.limit === 'number' ? payload.limit : DEFAULT_LIMIT
		const sagaRepo = container.repositoryManager.get('saga')
		const sagas = await sagaRepo.findStale({
			statuses: ['pending', 'in-progress', 'compensating'],
			olderThanMs,
			limit
		})

		let unresolved = 0

		for (const saga of sagas) {
			// Password-reset sagas never compensate: a stuck compensating
			// instance means the state is inconsistent and must be inspected.
			if (saga.status === 'compensating') {
				await this.deadLetter(
					saga,
					`Unexpected compensating saga (type: ${saga.type})`,
					context
				)
				continue
			}

			if (saga.status === 'pending') {
				await sagaRepo.updateInstanceStatus(saga.id, 'in-progress')
			}

			let resolved: boolean
			if (saga.type === SAGA_TYPES.authPasswordReset) {
				resolved = await this.resumePasswordReset(saga, context)
			} else {
				await this.deadLetter(
					saga,
					`Unsupported saga type: ${saga.type}`,
					context
				)
				resolved = true
			}
			if (!resolved) unresolved++
		}

		if (unresolved > 0) {
			await container.services.jobService.dispatchJobScript(
				'maintenance',
				'SagaReconcileJob',
				new Job({
					id: context.jobId ?? 'saga-reconciler',
					attempts: 0,
					logger
				}),
				{
					delayMs: 60_000,
					attempts: 5,
					backoff: { type: 'exponential', delayMs: 60_000 }
				}
			)
		}

		return { processed: sagas.length, unresolved }
	}

	private async resumePasswordReset(
		saga: SagaInstance,
		context: JobScriptContext
	): Promise<boolean> {
		const { container, logger } = context
		const sagaRepo = container.repositoryManager.get('saga')
		const userId = getStringField(saga.context, 'userId')
		const email = getStringField(saga.context, 'email')

		if (!userId) {
			await this.deadLetter(saga, 'Missing userId in saga context', context)
			return true
		}

		const consumeStep = saga.steps.find(
			step => step.name === PASSWORD_RESET_STEP_NAMES.consumeRecoveryTokens
		)
		if (consumeStep && consumeStep.status !== 'completed') {
			try {
				const tokenRepo = container.repositoryManager.get(
					'passwordRecoveryToken'
				)
				await tokenRepo.deleteAllUserTokens(userId)
				await sagaRepo.updateStepStatus(
					saga.id,
					PASSWORD_RESET_STEP_NAMES.consumeRecoveryTokens,
					{
						status: 'completed',
						payload: { userId },
						attempts: consumeStep.attempts + 1
					}
				)
			} catch (error) {
				const resolved = await this.markPasswordResetStepFailure(
					saga,
					consumeStep,
					error,
					context
				)
				return resolved
			}
		}

		const revokeStep = saga.steps.find(
			step => step.name === PASSWORD_RESET_STEP_NAMES.revokeSessions
		)
		if (revokeStep && revokeStep.status !== 'completed') {
			try {
				const sessionRepo = container.repositoryManager.get('session')
				await sessionRepo.deleteAllUserSessions(userId)
				await sagaRepo.updateStepStatus(
					saga.id,
					PASSWORD_RESET_STEP_NAMES.revokeSessions,
					{
						status: 'completed',
						payload: { userId },
						attempts: revokeStep.attempts + 1
					}
				)
			} catch (error) {
				const resolved = await this.markPasswordResetStepFailure(
					saga,
					revokeStep,
					error,
					context
				)
				return resolved
			}
		}

		const confirmationStep = saga.steps.find(
			step => step.name === PASSWORD_RESET_STEP_NAMES.sendConfirmation
		)
		if (confirmationStep && confirmationStep.status !== 'completed') {
			try {
				const userRepo = container.repositoryManager.get('user')
				const user = await userRepo.findById(userId)
				const confirmationJob = new Job({
					id: saga.id,
					attempts: confirmationStep.attempts,
					logger
				})
				confirmationJob.setData({
					email: email ?? user?.email ?? '',
					name: user?.name ?? ''
				})
				await container.services.jobService.dispatchUseCase(
					'emails',
					STABLE_USE_CASE_IDS.auth.sendPasswordResetConfirmationEmail,
					confirmationJob,
					{
						priority: 8,
						attempts: 5
					}
				)
				await sagaRepo.updateStepStatus(
					saga.id,
					PASSWORD_RESET_STEP_NAMES.sendConfirmation,
					{
						status: 'completed',
						payload: { userId },
						attempts: confirmationStep.attempts + 1
					}
				)
			} catch (error) {
				const resolved = await this.markPasswordResetStepFailure(
					saga,
					confirmationStep,
					error,
					context
				)
				return resolved
			}
		}

		await sagaRepo.updateInstanceStatus(saga.id, 'completed')
		return true
	}

	private async markPasswordResetStepFailure(
		saga: SagaInstance,
		step: SagaStep,
		error: unknown,
		context: JobScriptContext
	): Promise<boolean> {
		const { container, logger } = context
		const sagaRepo = container.repositoryManager.get('saga')
		const attempts = step.attempts + 1
		const message =
			error instanceof Error
				? error.message
				: 'Password-reset recovery step failed'

		await sagaRepo.updateStepStatus(saga.id, step.name, {
			status: 'failed',
			payload: { userId: getStringField(saga.context, 'userId') },
			lastError: message,
			attempts
		})
		await sagaRepo.updateInstanceStatus(saga.id, 'in-progress')
		logger.error(
			{ error, sagaId: saga.id, step: step.name, attempts },
			'Password-reset saga recovery step failed'
		)

		if (attempts >= MAX_ATTEMPTS) {
			await this.deadLetter(saga, message, context)
			return true
		}
		return false
	}

	private async deadLetter(
		saga: SagaInstance,
		message: string,
		context: JobScriptContext
	): Promise<void> {
		const { container, logger } = context
		await container.repositoryManager
			.get('saga')
			.updateInstanceStatus(saga.id, 'dead')
		logger.error(
			{ sagaId: saga.id, sagaType: saga.type, error: message },
			'Saga exhausted recovery attempts'
		)

		const job = new Job({
			id: saga.id,
			attempts: 0,
			logger
		})
		await container.services.auditService.record(
			'saga.dead_letter',
			job,
			'saga',
			saga.id,
			{ sagaType: saga.type, error: message },
			{ actorType: 'system' },
			{
				category: 'operational',
				severity: 'critical',
				result: { status: 'failed' }
			}
		)
	}
}
