import { DatabaseClientsMap } from '@/infrastructure/databaseManager'
import { createContainerMock } from '@/test-utils/mocks'
import { vi } from 'vitest'
import { PostgresSagaRepository } from './PostgresSagaRepository'

describe('PostgresSagaRepository', () => {
	const sagaInstanceDb = {
		create: vi.fn(),
		findUnique: vi.fn(),
		findMany: vi.fn(),
		update: vi.fn()
	}
	const sagaStepDb = {
		update: vi.fn()
	}
	let repository: PostgresSagaRepository

	beforeEach(() => {
		vi.clearAllMocks()
		repository = new PostgresSagaRepository(
			{
				sagaInstance: sagaInstanceDb,
				sagaStep: sagaStepDb
			} as unknown as DatabaseClientsMap['postgres'],
			createContainerMock()
		)
	})

	it('creates an instance with ordered steps', async () => {
		sagaInstanceDb.create.mockResolvedValue({
			id: 'saga-1',
			type: 'auth.signup.v1',
			status: 'pending',
			context: { userId: 'user-1' },
			createdAt: new Date('2026-12-06T12:00:00Z'),
			updatedAt: new Date('2026-12-06T12:00:00Z'),
			steps: [
				{
					id: 'step-1',
					sagaId: 'saga-1',
					name: 'createUser',
					status: 'completed',
					payload: null,
					attempts: 0,
					lastError: null,
					compensation: { type: 'hardDeleteUser', userId: 'user-1' },
					createdAt: new Date('2026-12-06T12:00:00Z'),
					updatedAt: new Date('2026-12-06T12:00:00Z')
				}
			]
		})

		const result = await repository.create({
			type: 'auth.signup.v1',
			context: { userId: 'user-1' },
			steps: [
				{
					name: 'createUser',
					status: 'completed',
					compensation: { type: 'hardDeleteUser', userId: 'user-1' }
				}
			]
		})

		expect(sagaInstanceDb.create).toHaveBeenCalledWith({
			data: {
				type: 'auth.signup.v1',
				status: 'pending',
				context: { userId: 'user-1' },
				steps: {
					create: [
						{
							name: 'createUser',
							status: 'completed',
							payload: undefined,
							compensation: {
								type: 'hardDeleteUser',
								userId: 'user-1'
							}
						}
					]
				}
			},
			include: { steps: true }
		})
		expect(result.status).toBe('pending')
		expect(result.steps[0].name).toBe('createUser')
	})

	it('uses an opaque transaction for create and status updates', async () => {
		const transactionDb = {
			sagaInstance: {
				create: vi.fn().mockResolvedValue({
					id: 'saga-1',
					type: 'auth.signup.v1',
					status: 'pending',
					context: {},
					createdAt: new Date(),
					updatedAt: new Date(),
					steps: []
				}),
				update: vi.fn()
			},
			sagaStep: {
				update: vi.fn()
			}
		} as unknown as DatabaseClientsMap['postgres']
		const transaction = transactionDb as unknown as never
		repository = new PostgresSagaRepository(
			transactionDb,
			createContainerMock()
		)

		await repository.create(
			{ type: 'auth.signup.v1', context: {}, steps: [] },
			transaction
		)
		await repository.updateStepStatus(
			'saga-1',
			'createToken',
			{ status: 'failed', lastError: 'Redis unavailable', attempts: 1 },
			transaction
		)
		await repository.updateInstanceStatus('saga-1', 'compensating', transaction)

		expect(transactionDb.sagaInstance.update).toHaveBeenCalled()
		expect(transactionDb.sagaStep.update).toHaveBeenCalled()
	})

	it('finds stale instances oldest first', async () => {
		sagaInstanceDb.findMany.mockResolvedValue([
			{
				id: 'saga-1',
				type: 'auth.signup.v1',
				status: 'pending',
				context: { userId: 'user-1' },
				createdAt: new Date('2026-12-06T11:00:00Z'),
				updatedAt: new Date('2026-12-06T11:00:00Z'),
				steps: []
			}
		])

		const result = await repository.findStale({
			statuses: ['pending', 'in-progress', 'compensating'],
			olderThanMs: 60_000,
			limit: 20
		})

		expect(sagaInstanceDb.findMany).toHaveBeenCalledWith({
			where: {
				status: { in: ['pending', 'in-progress', 'compensating'] },
				updatedAt: { lt: expect.any(Date) }
			},
			include: { steps: true },
			orderBy: { updatedAt: 'asc' },
			take: 20
		})
		expect(result[0].id).toBe('saga-1')
	})

	it('updates a step status and instance status', async () => {
		await repository.updateStepStatus('saga-1', 'createToken', {
			status: 'completed',
			payload: { token: 'stored-verification-token' },
			attempts: 1
		})
		await repository.updateInstanceStatus('saga-1', 'completed')

		expect(sagaStepDb.update).toHaveBeenCalledWith({
			where: {
				sagaId_name: { sagaId: 'saga-1', name: 'createToken' }
			},
			data: {
				status: 'completed',
				payload: { token: 'stored-verification-token' },
				attempts: 1
			}
		})
		expect(sagaInstanceDb.update).toHaveBeenCalledWith({
			where: { id: 'saga-1' },
			data: { status: 'completed' }
		})
	})

	it('returns null for an unknown saga', async () => {
		sagaInstanceDb.findUnique.mockResolvedValue(null)
		await expect(repository.findById('missing')).resolves.toBeNull()
	})

	it('maps provided statuses and nested JSON values', async () => {
		sagaInstanceDb.create.mockResolvedValue({
			id: 'saga-2',
			type: 'auth.signup.v1',
			status: 'in-progress',
			context: {
				userId: 'user-2',
				tags: ['a', 'b'],
				nested: { deep: true }
			},
			createdAt: new Date('2026-12-06T12:00:00Z'),
			updatedAt: new Date('2026-12-06T12:00:00Z'),
			steps: [
				{
					id: 'step-2',
					sagaId: 'saga-2',
					name: 'createToken',
					status: 'pending',
					payload: { token: 'abc', meta: { attempt: 1 } },
					attempts: 0,
					lastError: null,
					compensation: { type: 'deleteToken', token: 'abc' },
					createdAt: new Date('2026-12-06T12:00:00Z'),
					updatedAt: new Date('2026-12-06T12:00:00Z')
				},
				{
					id: 'step-3',
					sagaId: 'saga-2',
					name: 'sendEmail',
					status: 'pending',
					payload: null,
					attempts: 0,
					lastError: null,
					compensation: null,
					createdAt: new Date('2026-12-06T12:00:00Z'),
					updatedAt: new Date('2026-12-06T12:00:00Z')
				}
			]
		})

		const result = await repository.create({
			type: 'auth.signup.v1',
			status: 'in-progress',
			context: { userId: 'user-2' },
			steps: [
				{
					name: 'createToken',
					payload: { token: 'abc' },
					compensation: { type: 'deleteToken', token: 'abc' }
				}
			]
		})

		expect(result.status).toBe('in-progress')
		expect(result.context).toEqual({
			userId: 'user-2',
			tags: ['a', 'b'],
			nested: { deep: true }
		})
		expect(result.steps[0].payload).toEqual({
			token: 'abc',
			meta: { attempt: 1 }
		})
	})

	it('applies partial step patches without undefined keys', async () => {
		await repository.updateStepStatus('saga-1', 'createToken', {
			status: 'failed'
		})
		expect(sagaStepDb.update).toHaveBeenLastCalledWith({
			where: { sagaId_name: { sagaId: 'saga-1', name: 'createToken' } },
			data: { status: 'failed' }
		})

		await repository.updateStepStatus('saga-1', 'createToken', {
			status: 'failed',
			lastError: 'timeout',
			compensation: { type: 'hardDeleteUser' }
		})
		expect(sagaStepDb.update).toHaveBeenLastCalledWith({
			where: { sagaId_name: { sagaId: 'saga-1', name: 'createToken' } },
			data: {
				status: 'failed',
				lastError: 'timeout',
				compensation: { type: 'hardDeleteUser' }
			}
		})
	})

	it('returns a mapped instance from findById', async () => {
		sagaInstanceDb.findUnique.mockResolvedValue({
			id: 'saga-3',
			type: 'auth.signup.v1',
			status: 'completed',
			context: {},
			createdAt: new Date('2026-12-06T12:00:00Z'),
			updatedAt: new Date('2026-12-06T12:00:00Z'),
			steps: []
		})

		const result = await repository.findById('saga-3')
		expect(result?.status).toBe('completed')
		expect(result?.steps).toEqual([])
	})

	it('normalizes undefined json fields to null', async () => {
		sagaInstanceDb.findUnique.mockResolvedValue({
			id: 'saga-undef',
			type: 'auth.signup.v1',
			status: 'pending',
			context: undefined,
			createdAt: new Date(),
			updatedAt: new Date(),
			steps: [
				{
					id: 'step-undef',
					sagaId: 'saga-undef',
					name: 'createToken',
					status: 'pending',
					payload: undefined,
					attempts: 0,
					lastError: null,
					compensation: undefined,
					createdAt: new Date(),
					updatedAt: new Date()
				}
			]
		})

		const result = await repository.findById('saga-undef')
		expect(result?.context).toBeNull()
		expect(result?.steps[0].payload).toBeNull()
		expect(result?.steps[0].compensation).toBeNull()
	})

	it('rejects invalid persisted saga and step statuses', async () => {
		sagaInstanceDb.findUnique.mockResolvedValue({
			id: 'saga-bad',
			type: 'auth.signup.v1',
			status: 'bogus',
			context: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			steps: []
		})
		await expect(repository.findById('saga-bad')).rejects.toThrow(
			'Invalid saga status: bogus'
		)

		sagaInstanceDb.findUnique.mockResolvedValue({
			id: 'saga-bad-step',
			type: 'auth.signup.v1',
			status: 'pending',
			context: {},
			createdAt: new Date(),
			updatedAt: new Date(),
			steps: [
				{
					id: 'step-bad',
					sagaId: 'saga-bad-step',
					name: 'createToken',
					status: 'bogus',
					payload: null,
					attempts: 0,
					lastError: null,
					compensation: null,
					createdAt: new Date(),
					updatedAt: new Date()
				}
			]
		})
		await expect(repository.findById('saga-bad-step')).rejects.toThrow(
			'Invalid saga step status: bogus'
		)
	})
})
