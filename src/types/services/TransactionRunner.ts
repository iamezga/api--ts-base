/**
 * Opaque handle to an in-flight store transaction.
 *
 * Only the provider that issued it (via {@link TransactionRunner}) knows how to
 * unwrap it to its vendor-specific client. Repositories accept it as an optional
 * parameter and cast internally — domain contracts and use cases never see
 * vendor types (e.g. `Prisma.TransactionClient`).
 */
declare const transactionContextBrand: unique symbol

export interface TransactionContext {
	readonly [transactionContextBrand]: 'transaction'
}

export interface TransactionRunner {
	withTransaction<T>(
		operation: (transaction: TransactionContext) => Promise<T>
	): Promise<T>
}
