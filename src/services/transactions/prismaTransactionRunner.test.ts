import { describe, expect, it, vi } from 'vitest'
import { createPrismaTransactionRunner } from './prismaTransactionRunner'

describe('createPrismaTransactionRunner', () => {
	it('runs the operation through the initialized postgres transaction client', async () => {
		const transactionClient = { transaction: true }
		const withTransaction = vi.fn(
			async (
				operation: (transaction: typeof transactionClient) => Promise<string>
			) => operation(transactionClient)
		)
		const databaseManager = {
			get: vi.fn(() => ({ $transaction: withTransaction }))
		}

		const runner = createPrismaTransactionRunner(
			databaseManager as unknown as Parameters<
				typeof createPrismaTransactionRunner
			>[0]
		)

		let receivedTransaction: unknown
		await expect(
			runner.withTransaction(async transaction => {
				receivedTransaction = transaction
				return 'committed'
			})
		).resolves.toBe('committed')
		expect(receivedTransaction).toBe(transactionClient)
		expect(databaseManager.get).toHaveBeenCalledWith('postgres')
		expect(withTransaction).toHaveBeenCalledOnce()
	})

	it('propagates transaction failures', async () => {
		const transactionError = new Error('transaction failed')
		const databaseManager = {
			get: vi.fn(() => ({
				$transaction: vi.fn(async () => {
					throw transactionError
				})
			}))
		}

		const runner = createPrismaTransactionRunner(
			databaseManager as unknown as Parameters<
				typeof createPrismaTransactionRunner
			>[0]
		)

		await expect(
			runner.withTransaction(async () => 'unreachable')
		).rejects.toBe(transactionError)
	})
})
