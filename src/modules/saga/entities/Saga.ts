export type SagaStatus =
	| 'pending'
	| 'in-progress'
	| 'completed'
	| 'compensating'
	| 'compensated'
	| 'dead'

export type SagaStepStatus =
	'pending' | 'completed' | 'failed' | 'compensated' | 'skipped'

export type SagaJsonValue =
	| string
	| number
	| boolean
	| null
	| SagaJsonValue[]
	| { [key: string]: SagaJsonValue }

export interface SagaStep {
	id: string
	sagaId: string
	name: string
	status: SagaStepStatus
	payload: SagaJsonValue | null
	attempts: number
	lastError: string | null
	compensation: SagaJsonValue | null
	createdAt: Date
	updatedAt: Date
}

export interface SagaInstance {
	id: string
	type: string
	status: SagaStatus
	context: SagaJsonValue
	createdAt: Date
	updatedAt: Date
	steps: SagaStep[]
}

export interface SagaStepInput {
	name: string
	status?: SagaStepStatus
	payload?: SagaJsonValue
	compensation?: SagaJsonValue
}

export interface SagaInstanceInput {
	type: string
	status?: SagaStatus
	context: SagaJsonValue
	steps: SagaStepInput[]
}

export interface SagaStepPatch {
	status: SagaStepStatus
	payload?: SagaJsonValue
	lastError?: string | null
	attempts?: number
	compensation?: SagaJsonValue
}
