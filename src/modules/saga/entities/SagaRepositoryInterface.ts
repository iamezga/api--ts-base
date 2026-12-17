import { TransactionContext } from '@/types/services/TransactionRunner'
import {
	SagaInstance,
	SagaInstanceInput,
	SagaStatus,
	SagaStepPatch
} from './Saga'

export interface SagaRepositoryInterface {
	create(
		instance: SagaInstanceInput,
		transaction?: TransactionContext
	): Promise<SagaInstance>
	findById(id: string): Promise<SagaInstance | null>
	findStale(options: {
		statuses: SagaStatus[]
		olderThanMs: number
		limit: number
	}): Promise<SagaInstance[]>
	updateStepStatus(
		sagaId: string,
		stepName: string,
		patch: SagaStepPatch,
		transaction?: TransactionContext
	): Promise<void>
	updateInstanceStatus(
		sagaId: string,
		status: SagaStatus,
		transaction?: TransactionContext
	): Promise<void>
}
