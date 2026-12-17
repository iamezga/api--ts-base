/**
 * Stable identifiers shared by saga producers (use cases) and the
 * SagaReconcileJob consumer. Step names and saga types are persisted in
 * Postgres, so they must never change once released — rename = new saga
 * type/version suffix instead.
 */

export const SAGA_TYPES = {
	authPasswordReset: 'auth.passwordReset.v1'
} as const

export const PASSWORD_RESET_STEP_NAMES = {
	updatePassword: 'updatePassword',
	consumeRecoveryTokens: 'consumeRecoveryTokens',
	revokeSessions: 'revokeSessions',
	sendConfirmation: 'sendConfirmation'
} as const
