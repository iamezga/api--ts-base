import * as Sentry from '@sentry/node'
import { vi } from 'vitest'
import { AuditRepositoryInterface } from '../modules/audit'
import { AuditResultStatus } from '../modules/audit/entities/AuditCatalog'
import { JobInterface } from '../types/job/JobInterface'
import { AuditService } from './auditService'

vi.mock('@sentry/node', () => ({
	captureException: vi.fn()
}))

describe('AuditService', () => {
	const mockInsert = vi.fn()
	const mockAuditRepository = {
		insert: mockInsert
	} as unknown as AuditRepositoryInterface

	const baseJob = {
		getMeta: vi.fn(() => ({ ip: '127.0.0.1', sessionId: 'session-1' })),
		getUser: vi.fn(() => ({
			id: 'user-1',
			email: 'test@example.com',
			membership: {
				id: 'membership-1',
				organization: { id: 'org-1' },
				role: { id: 'role-1' }
			}
		})),
		getPublicUser: vi.fn(() => ({
			id: 'user-1',
			email: 'test@example.com'
		})),
		getId: vi.fn(() => 'job-123'),
		logger: { error: vi.fn() }
	}

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('should insert audit record when authenticated user exists', async () => {
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'auth.login',
			baseJob as unknown as JobInterface,
			'session',
			'123',
			{
				field: 'value'
			}
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		const inserted = mockInsert.mock.calls[0][0]
		expect(inserted.action).toBe('auth.login')
		expect(inserted.user).toMatchObject({
			userId: 'user-1',
			userEmail: 'test@example.com',
			sessionId: 'session-1',
			membershipId: 'membership-1',
			organizationId: 'org-1',
			roleId: 'role-1'
		})
		expect(inserted.resource.resourceType).toBe('session')
		expect(inserted.payload).toEqual({ field: 'value' })
	})

	it('should insert audit record when overrides are provided for a public flow', async () => {
		const jobWithoutUser = {
			...baseJob,
			getUser: vi.fn(() => {
				throw new Error('no user in context')
			}),
			getPublicUser: vi.fn(() => undefined)
		}
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'auth.login',
			jobWithoutUser as unknown as JobInterface,
			'session',
			'session-2',
			undefined,
			{
				userId: 'user-2',
				userEmail: 'public@example.com',
				sessionId: 'session-2'
			}
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockInsert.mock.calls[0][0].user).toMatchObject({
			userId: 'user-2',
			userEmail: 'public@example.com',
			sessionId: 'session-2'
		})
	})

	it('should insert anonymous audit when actor context cannot be resolved', async () => {
		const jobNoUser = {
			...baseJob,
			getUser: vi.fn(() => {
				throw new Error('no user in context')
			}),
			getPublicUser: vi.fn(() => null),
			getMeta: vi.fn(() => ({ ip: '127.0.0.1' }))
		}
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'auth.login',
			jobNoUser as unknown as JobInterface,
			'session',
			'123'
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockInsert.mock.calls[0][0].user).toMatchObject({
			actorType: 'anonymous',
			userId: 'anonymous',
			userEmail: 'anonymous@local'
		})
	})

	it('should insert system audit when no user identity and execution source is internal', async () => {
		const jobSystem = {
			...baseJob,
			getUser: vi.fn(() => {
				throw new Error('no user in context')
			}),
			getPublicUser: vi.fn(() => null),
			getMeta: vi.fn(() => ({
				ip: '127.0.0.1',
				executionSource: 'worker',
				initiatedBy: 'system'
			}))
		}
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'resource.updated',
			jobSystem as unknown as JobInterface,
			'cache',
			'entry-1'
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockInsert.mock.calls[0][0].user).toMatchObject({
			actorType: 'system',
			userId: 'system',
			userEmail: 'system@local'
		})
	})

	it('should apply valid category and severity overrides', async () => {
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'resource.updated',
			baseJob as unknown as JobInterface,
			'cache',
			'entry-1',
			undefined,
			undefined,
			{
				category: 'compliance',
				severity: 'critical',
				tags: ['custom-tag']
			}
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockInsert.mock.calls[0][0].classification).toMatchObject({
			category: 'compliance',
			severity: 'critical',
			tags: ['custom-tag']
		})
	})

	it('should fall back to defaults when category and severity overrides are invalid', async () => {
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'resource.updated',
			baseJob as unknown as JobInterface,
			'cache',
			'entry-1',
			undefined,
			undefined,
			{
				category: 'bogus' as never,
				severity: 'bogus' as never
			}
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockInsert.mock.calls[0][0].classification).toMatchObject({
			category: 'operational',
			severity: 'info'
		})
	})

	it('should default actorType to anonymous when overrides clear it', async () => {
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'auth.login',
			baseJob as unknown as JobInterface,
			'session',
			'123',
			undefined,
			{ actorType: undefined } as never
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockInsert.mock.calls[0][0].user.actorType).toBe('anonymous')
	})

	it('should fall back to the default result status when an invalid one is provided', async () => {
		const service = new AuditService(mockAuditRepository)

		await service.record(
			'auth.login',
			baseJob as unknown as JobInterface,
			'session',
			'123',
			undefined,
			undefined,
			{
				result: { status: 'bogus' as AuditResultStatus }
			}
		)

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockInsert.mock.calls[0][0].classification.result.status).toBe(
			'success'
		)
	})

	it('should log error and send to Sentry if insert fails', async () => {
		const error = new Error('DB fail')
		mockInsert.mockRejectedValueOnce(error)

		const service = new AuditService(mockAuditRepository)

		await service.record(
			'auth.login',
			baseJob as unknown as JobInterface,
			'session',
			'123'
		)

		expect(baseJob.logger.error).toHaveBeenCalledWith(
			{ error },
			'Failed to record audit event.'
		)
		expect(Sentry.captureException).toHaveBeenCalledWith(
			error,
			expect.any(Object)
		)
	})
})
