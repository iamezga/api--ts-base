import { DatabaseManager } from '@/infrastructure/databaseManager'
import {
	TransactionContext,
	TransactionRunner
} from '@/types/services/TransactionRunner'

export const createPrismaTransactionRunner = (
	databaseManager: DatabaseManager
): TransactionRunner => ({
	async withTransaction(operation) {
		return databaseManager
			.get('postgres')
			.$transaction(transaction =>
				operation(transaction as unknown as TransactionContext)
			)
	}
})
