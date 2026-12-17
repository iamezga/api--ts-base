import { vi } from 'vitest'
import { SagaReconcileJob } from './SagaReconcileJob'
import { SagaInstance, SagaStep } from '@/modules/saga/entities/Saga'
import { createLoggerMock } from '@/test-utils/mocks'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobScriptContext } from '@/types/jobScript/JobScriptInterface'

const makeStep = (
	name: string,
	status: SagaStep['status'],
	attempts = 0
): SagaStep => ({
	id: `step-${name}`,
	sagaId: 'saga-1',
	name,
	status,
	payload: { userId: 'user-1' },
	attempts,
	lastError: null,
	compensation: null,
	createdAt: new Date('2026-12-06T12:00:00Z'),
	updatedAt: new Date('2026-12-06T12:00:00Z')
})

const makePasswordResetSaga = (
	steps: SagaStep[],
	overrides: Partial<SagaInstance> = {}
): SagaInstance => ({
	id: 'saga-1',
	type: 'auth.passwordReset.v1',
	status: 'in-progress',
	context: { userId: 'user-1', email: 'user@example.com' },
	createdAt: new Date('2026-12-06T12:00:00Z'),
	updatedAt: new Date('2026-12-06T12:00:00Z'),
	steps,
	...overrides
})

describe('SagaReconcileJob', () => {
	let sagaRepo: {
		findStale: ReturnType<typeof vi.fn>
		updateStepStatus: ReturnType<typeof vi.fn>
		updateInstanceStatus: ReturnType<typeof vi.fn>
	}
	let userRepo: { findById: ReturnType<typeof vi.fn> }
	let jobService: {
		dispatchUseCase: ReturnType<typeof vi.fn>
		dispatchJobScript: ReturnType<typeof vi.fn>
	}
	let auditService: { record: ReturnType<typeof vi.fn> }
	let passwordRecoveryTokenRepo: {
		deleteAllUserTokens: ReturnType<typeof vi.fn>
	}
	let sessionRepo: { deleteAllUserSessions: ReturnType<typeof vi.fn> }
	let context: JobScriptContext

	beforeEach(() => {
		vi.clearAllMocks()
		sagaRepo = {
			findStale: vi.fn(),
			updateStepStatus: vi.fn(),
			updateInstanceStatus: vi.fn()
		}
		userRepo = { findById: vi.fn() }
		jobService = {
			dispatchUseCase: vi.fn(),
			dispatchJobScript: vi.fn()
		}
		auditService = { record: vi.fn() }
		passwordRecoveryTokenRepo = { deleteAllUserTokens: vi.fn() }
		sessionRepo = { deleteAllUserSessions: vi.fn() }
		const container = {
			repositoryManager: {
				get: vi.fn((key: string) => {
					if (key === 'saga') return sagaRepo
					if (key === 'passwordRecoveryToken') {
						return passwordRecoveryTokenRepo
					}
					if (key === 'session') return sessionRepo
					if (key === 'user') return userRepo
					throw new Error(`Unexpected repository: ${key}`)
				})
			},
			services: {
				jobService,
				auditService
			}
		} as unknown as DependencyContainer
		context = {
			container,
			logger: createLoggerMock() as unknown as JobScriptContext['logger'],
			jobId: 'reconcile-1'
		}
	})

	it('scans stale sagas with the maintenance grace period', async () => {
		sagaRepo.findStale.mockResolvedValue([])

		const result = await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.findStale).toHaveBeenCalledWith({
			statuses: ['pending', 'in-progress', 'compensating'],
			olderThanMs: 60_000,
			limit: 50
		})
		expect(result).toEqual({ processed: 0, unresolved: 0 })
	})

	it('honors custom stale window and limit from the payload', async () => {
		sagaRepo.findStale.mockResolvedValue([])

		await new SagaReconcileJob().run({ olderThanMs: 5_000, limit: 10 }, context)

		expect(sagaRepo.findStale).toHaveBeenCalledWith({
			statuses: ['pending', 'in-progress', 'compensating'],
			olderThanMs: 5_000,
			limit: 10
		})
	})

	it('resumes a password-reset saga and skips completed cleanup steps', async () => {
		const saga = makePasswordResetSaga(
			[
				makeStep('updatePassword', 'completed'),
				makeStep('consumeRecoveryTokens', 'completed'),
				makeStep('revokeSessions', 'pending'),
				makeStep('sendConfirmation', 'pending')
			],
			{ status: 'pending' }
		)
		sagaRepo.findStale.mockResolvedValue([saga])
		sessionRepo.deleteAllUserSessions.mockResolvedValue(undefined)
		userRepo.findById.mockResolvedValue({
			id: 'user-1',
			name: 'Ada',
			email: 'user@example.com'
		})

		await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'saga-1',
			'in-progress'
		)
		expect(passwordRecoveryTokenRepo.deleteAllUserTokens).not.toHaveBeenCalled()
		expect(sessionRepo.deleteAllUserSessions).toHaveBeenCalledWith('user-1')
		expect(jobService.dispatchUseCase).toHaveBeenCalledWith(
			'emails',
			'auth.email.password.reset.confirmation',
			expect.any(Object),
			expect.objectContaining({ priority: 8, attempts: 5 })
		)
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'saga-1',
			'completed'
		)
	})

	it('dead-letters a password-reset cleanup step after max attempts', async () => {
		const saga = makePasswordResetSaga([
			makeStep('updatePassword', 'completed'),
			makeStep('consumeRecoveryTokens', 'failed', 4)
		])
		sagaRepo.findStale.mockResolvedValue([saga])
		passwordRecoveryTokenRepo.deleteAllUserTokens.mockRejectedValue(
			new Error('redis unavailable')
		)

		await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'saga-1',
			'consumeRecoveryTokens',
			expect.objectContaining({
				status: 'failed',
				attempts: 5
			})
		)
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith('saga-1', 'dead')
		expect(auditService.record).toHaveBeenCalledWith(
			'saga.dead_letter',
			expect.any(Object),
			'saga',
			'saga-1',
			expect.objectContaining({ sagaType: 'auth.passwordReset.v1' }),
			{ actorType: 'system' },
			expect.objectContaining({ severity: 'critical' })
		)
	})

	it('dead-letters an unknown saga type', async () => {
		const saga = makePasswordResetSaga(
			[makeStep('updatePassword', 'completed')],
			{
				type: 'auth.unknown.v1'
			}
		)
		sagaRepo.findStale.mockResolvedValue([saga])

		await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith('saga-1', 'dead')
		expect(auditService.record).toHaveBeenCalledWith(
			'saga.dead_letter',
			expect.any(Object),
			'saga',
			'saga-1',
			expect.objectContaining({
				error: 'Unsupported saga type: auth.unknown.v1'
			}),
			{ actorType: 'system' },
			expect.objectContaining({ severity: 'critical' })
		)
	})

	it('dead-letters a compensating password-reset saga', async () => {
		const saga = makePasswordResetSaga([], { status: 'compensating' })
		sagaRepo.findStale.mockResolvedValue([saga])

		const result = await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith('saga-1', 'dead')
		expect(auditService.record).toHaveBeenCalledWith(
			'saga.dead_letter',
			expect.any(Object),
			'saga',
			'saga-1',
			expect.objectContaining({
				error: 'Unexpected compensating saga (type: auth.passwordReset.v1)'
			}),
			{ actorType: 'system' },
			expect.objectContaining({ severity: 'critical' })
		)
		expect(result).toEqual({ processed: 1, unresolved: 0 })
	})

	it('dead-letters a password-reset saga missing userId', async () => {
		const saga = makePasswordResetSaga(
			[makeStep('consumeRecoveryTokens', 'pending')],
			{ context: {} }
		)
		sagaRepo.findStale.mockResolvedValue([saga])

		const result = await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith('saga-1', 'dead')
		expect(auditService.record).toHaveBeenCalledWith(
			'saga.dead_letter',
			expect.any(Object),
			'saga',
			'saga-1',
			expect.objectContaining({ error: 'Missing userId in saga context' }),
			{ actorType: 'system' },
			expect.objectContaining({ severity: 'critical' })
		)
		expect(result).toEqual({ processed: 1, unresolved: 0 })
	})

	it('completes a pending consumeRecoveryTokens step and finishes the saga', async () => {
		const saga = makePasswordResetSaga([
			makeStep('updatePassword', 'completed'),
			makeStep('consumeRecoveryTokens', 'pending')
		])
		sagaRepo.findStale.mockResolvedValue([saga])
		passwordRecoveryTokenRepo.deleteAllUserTokens.mockResolvedValue(undefined)

		const result = await new SagaReconcileJob().run({}, context)

		expect(passwordRecoveryTokenRepo.deleteAllUserTokens).toHaveBeenCalledWith(
			'user-1'
		)
		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'saga-1',
			'consumeRecoveryTokens',
			expect.objectContaining({
				status: 'completed',
				payload: { userId: 'user-1' },
				attempts: 1
			})
		)
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'saga-1',
			'completed'
		)
		expect(result).toEqual({ processed: 1, unresolved: 0 })
	})

	it('marks revokeSessions failure with a non-Error and stays unresolved', async () => {
		const saga = makePasswordResetSaga([
			makeStep('consumeRecoveryTokens', 'completed'),
			makeStep('revokeSessions', 'failed', 1)
		])
		sagaRepo.findStale.mockResolvedValue([saga])
		sessionRepo.deleteAllUserSessions.mockRejectedValue('redis gone')

		const result = await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'saga-1',
			'revokeSessions',
			expect.objectContaining({
				status: 'failed',
				lastError: 'Password-reset recovery step failed',
				attempts: 2
			})
		)
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'saga-1',
			'in-progress'
		)
		expect(sagaRepo.updateInstanceStatus).not.toHaveBeenCalledWith(
			'saga-1',
			'dead'
		)
		expect(jobService.dispatchJobScript).toHaveBeenCalledWith(
			'maintenance',
			'SagaReconcileJob',
			expect.any(Object),
			expect.objectContaining({ delayMs: 60_000, attempts: 5 })
		)
		expect(result).toEqual({ processed: 1, unresolved: 1 })
	})

	it('falls back to a default job id when re-dispatching unresolved sagas', async () => {
		const contextWithoutJobId: JobScriptContext = {
			container: context.container,
			logger: context.logger
		}
		const saga = makePasswordResetSaga([
			makeStep('consumeRecoveryTokens', 'completed'),
			makeStep('revokeSessions', 'failed', 1)
		])
		sagaRepo.findStale.mockResolvedValue([saga])
		sessionRepo.deleteAllUserSessions.mockRejectedValue('redis gone')

		const result = await new SagaReconcileJob().run({}, contextWithoutJobId)

		expect(jobService.dispatchJobScript).toHaveBeenCalledWith(
			'maintenance',
			'SagaReconcileJob',
			expect.objectContaining({ id: 'saga-reconciler' }),
			expect.objectContaining({ delayMs: 60_000, attempts: 5 })
		)
		expect(result).toEqual({ processed: 1, unresolved: 1 })
	})

	it('dead-letters sendConfirmation after max attempts', async () => {
		const saga = makePasswordResetSaga(
			[
				makeStep('consumeRecoveryTokens', 'completed'),
				makeStep('revokeSessions', 'completed'),
				makeStep('sendConfirmation', 'failed', 4)
			],
			{ context: { userId: 'user-1' } }
		)
		sagaRepo.findStale.mockResolvedValue([saga])
		userRepo.findById.mockResolvedValue(null)
		jobService.dispatchUseCase.mockRejectedValue(new Error('queue down'))

		const result = await new SagaReconcileJob().run({}, context)

		expect(sagaRepo.updateStepStatus).toHaveBeenCalledWith(
			'saga-1',
			'sendConfirmation',
			expect.objectContaining({ status: 'failed', attempts: 5 })
		)
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith('saga-1', 'dead')
		expect(auditService.record).toHaveBeenCalledWith(
			'saga.dead_letter',
			expect.any(Object),
			'saga',
			'saga-1',
			expect.objectContaining({ sagaType: 'auth.passwordReset.v1' }),
			{ actorType: 'system' },
			expect.objectContaining({ severity: 'critical' })
		)
		expect(result).toEqual({ processed: 1, unresolved: 0 })
	})

	it('falls back to empty email and name when the user lookup fails', async () => {
		const saga = makePasswordResetSaga(
			[
				makeStep('consumeRecoveryTokens', 'completed'),
				makeStep('revokeSessions', 'completed'),
				makeStep('sendConfirmation', 'pending')
			],
			{ context: { userId: 'user-1' } }
		)
		sagaRepo.findStale.mockResolvedValue([saga])
		userRepo.findById.mockResolvedValue(null)

		const result = await new SagaReconcileJob().run({}, context)

		const confirmationJob = jobService.dispatchUseCase.mock.calls[0][2]
		expect(confirmationJob.getData()).toEqual({ email: '', name: '' })
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'saga-1',
			'completed'
		)
		expect(result).toEqual({ processed: 1, unresolved: 0 })
	})

	it('completes a password-reset saga with no pending steps', async () => {
		const saga = makePasswordResetSaga(
			[makeStep('updatePassword', 'completed')],
			{ context: { userId: 'user-1' } }
		)
		sagaRepo.findStale.mockResolvedValue([saga])

		const result = await new SagaReconcileJob().run({}, context)

		expect(passwordRecoveryTokenRepo.deleteAllUserTokens).not.toHaveBeenCalled()
		expect(sessionRepo.deleteAllUserSessions).not.toHaveBeenCalled()
		expect(sagaRepo.updateInstanceStatus).toHaveBeenCalledWith(
			'saga-1',
			'completed'
		)
		expect(result).toEqual({ processed: 1, unresolved: 0 })
	})
})
