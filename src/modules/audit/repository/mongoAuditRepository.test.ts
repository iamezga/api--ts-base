import { Db } from 'mongodb'
import { vi } from 'vitest'
import { DependencyContainer } from '../../../types/core/dependencyContainer'
import {
	createContainerMock,
	createLoggerMock,
	createRepositoryManagerMock
} from '../../../test-utils/mocks'
import { Audit, AuditInput } from '../entities/Audit'
import { AuditFilters } from '../entities/AuditFilters'
import { MongoAuditRepository } from './MongoAuditRepository'

describe('MongoAuditRepository', () => {
	let repository: MongoAuditRepository
	let dbMock: Db
	let collectionMock: {
		insertOne: ReturnType<typeof vi.fn>
		findOne: ReturnType<typeof vi.fn>
		find: ReturnType<typeof vi.fn>
		countDocuments: ReturnType<typeof vi.fn>
	}
	let insertOneMock: ReturnType<typeof vi.fn>
	let findOneMock: ReturnType<typeof vi.fn>
	let findMock: ReturnType<typeof vi.fn>
	let countDocumentsMock: ReturnType<typeof vi.fn>
	let loggerMock: ReturnType<typeof createLoggerMock>
	let containerMock: DependencyContainer

	beforeEach(() => {
		insertOneMock = vi.fn()
		findOneMock = vi.fn()
		findMock = vi.fn()
		countDocumentsMock = vi.fn()

		collectionMock = {
			insertOne: insertOneMock,
			findOne: findOneMock,
			find: findMock,
			countDocuments: countDocumentsMock
		}

		dbMock = {
			collection: vi.fn().mockReturnValue(collectionMock)
		} as unknown as Db

		loggerMock = createLoggerMock()

		containerMock = createContainerMock({
			logger: loggerMock,
			repositoryManager: createRepositoryManagerMock()
		})

		// Use constructor injection instead of setContext
		repository = new MongoAuditRepository(dbMock, containerMock)
	})

	it('should cover getCustomContainer return and call insertOne successfully', async () => {
		const auditInput: AuditInput = {
			action: 'user.created',
			jobId: 'job123',
			timestamp: new Date(),
			user: {
				userId: 'u1',
				userEmail: 'user@example.com',
				organizationId: 'org1',
				roleId: 'role1',
				actorType: 'user'
			},
			resource: {
				resourceType: 'User',
				resourceId: '123'
			},
			payload: { extra: 'data' },
			ip: '127.0.0.1',
			classification: {
				category: 'security',
				severity: 'warning',
				result: {
					status: 'success'
				}
			}
		}

		await repository.insert(auditInput)

		expect(collectionMock.insertOne).toHaveBeenCalledWith({
			...auditInput,
			payload: {
				__auditMeta: {
					category: 'security',
					severity: 'warning',
					resultStatus: 'success',
					resultErrorCode: undefined,
					resultMessage: undefined,
					tags: []
				},
				data: { extra: 'data' }
			}
		})
	})

	it('should insert with tags and null payload when payload is omitted', async () => {
		const auditInput: AuditInput = {
			action: 'user.created',
			jobId: 'job789',
			timestamp: new Date(),
			user: {
				userId: 'u3',
				userEmail: 'u3@example.com',
				actorType: 'user'
			},
			resource: {
				resourceType: 'User',
				resourceId: '789'
			},
			classification: {
				category: 'compliance',
				severity: 'info',
				result: { status: 'success' },
				tags: ['pii', 'export']
			}
		}

		await repository.insert(auditInput)

		expect(collectionMock.insertOne).toHaveBeenCalledWith(
			expect.objectContaining({
				payload: {
					__auditMeta: expect.objectContaining({
						tags: ['pii', 'export']
					}),
					data: null
				}
			})
		)
	})

	it('should log error if insertOne fails', async () => {
		const auditInput: AuditInput = {
			action: 'user.deleted',
			jobId: 'job456',
			timestamp: new Date(),
			user: {
				userId: 'u2',
				userEmail: 'admin@example.com',
				organizationId: 'org2',
				roleId: 'role2',
				actorType: 'user'
			},
			resource: {
				resourceType: 'User',
				resourceId: '456'
			},
			classification: {
				category: 'security',
				severity: 'critical',
				result: {
					status: 'failed',
					errorCode: 'ERR_DELETE',
					message: 'Failed to delete user'
				}
			},
			payload: { reason: 'violation of terms' },
			ip: '127.0.0.1'
		}

		const error = new Error('insert failed')
		insertOneMock.mockRejectedValueOnce(error)

		await repository.insert(auditInput)

		expect(loggerMock.error).toHaveBeenCalledWith(
			{ error },
			'Failed to insert audit record (Mongo).'
		)
	})

	describe('findById', () => {
		it('should find audit record by id', async () => {
			const mockAudit = {
				_id: 'audit-1',
				action: 'resource.viewed',
				jobId: 'job-1',
				timestamp: new Date(),
				classification: {
					category: 'operational',
					severity: 'info',
					result: { status: 'success' }
				},
				user: {
					actorType: 'user',
					userId: 'u1',
					userEmail: 'u1@example.com'
				},
				resource: { resourceType: 'user', resourceId: '123' }
			} satisfies Audit
			findOneMock.mockResolvedValue(mockAudit)

			const result = await repository.findById('audit-1')

			expect(collectionMock.findOne).toHaveBeenCalledWith({ _id: 'audit-1' })
			expect(result).toEqual(mockAudit)
		})

		it('should return null when record not found', async () => {
			findOneMock.mockResolvedValue(null)

			const result = await repository.findById('non-existent')

			expect(result).toBeNull()
		})

		it('should handle errors and return null', async () => {
			const error = new Error('Find failed')
			findOneMock.mockRejectedValue(error)

			const result = await repository.findById('audit-1')

			expect(result).toBeNull()
			expect(loggerMock.error).toHaveBeenCalledWith(
				{ error, id: 'audit-1' },
				'Failed to find audit record by ID (Mongo).'
			)
		})
	})

	describe('find', () => {
		const mockFindChain = {
			skip: vi.fn().mockReturnThis(),
			limit: vi.fn().mockReturnThis(),
			sort: vi.fn().mockReturnThis(),
			toArray: vi.fn()
		}

		beforeEach(() => {
			findMock.mockReturnValue(mockFindChain)
		})

		it('should find records with basic pagination', async () => {
			const filters: AuditFilters = {}
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			const mockRecords = [
				{
					_id: '1',
					action: 'user.created',
					jobId: 'j1',
					timestamp: new Date(),
					classification: {
						category: 'operational',
						severity: 'info',
						result: { status: 'success' }
					},
					user: {
						actorType: 'user',
						userId: 'u1',
						userEmail: 'u1@example.com'
					},
					resource: { resourceType: 'user', resourceId: '1' }
				},
				{
					_id: '2',
					action: 'resource.viewed',
					jobId: 'j2',
					timestamp: new Date(),
					classification: {
						category: 'operational',
						severity: 'info',
						result: { status: 'success' }
					},
					user: {
						actorType: 'user',
						userId: 'u2',
						userEmail: 'u2@example.com'
					},
					resource: { resourceType: 'user', resourceId: '2' }
				}
			] satisfies Audit[]

			countDocumentsMock.mockResolvedValue(2)
			mockFindChain.toArray.mockResolvedValue(mockRecords)

			const result = await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({})
			expect(mockFindChain.skip).toHaveBeenCalledWith(0)
			expect(mockFindChain.limit).toHaveBeenCalledWith(10)
			expect(mockFindChain.sort).toHaveBeenCalledWith({ timestamp: -1 })
			expect(result.items).toEqual(mockRecords)
			expect(result.pagination.totalItems).toBe(2)
		})

		it('should filter by action', async () => {
			const filters: AuditFilters = { action: 'user.created' }
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'asc' as const
			}

			countDocumentsMock.mockResolvedValue(1)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				action: 'user.created'
			})
			expect(mockFindChain.sort).toHaveBeenCalledWith({ timestamp: 1 })
		})

		it('should filter by organizationId', async () => {
			const filters: AuditFilters = { organizationId: 'org-123' }
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			countDocumentsMock.mockResolvedValue(5)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				'user.organizationId': 'org-123'
			})
		})

		it('should filter by classification and actor fields', async () => {
			const filters: AuditFilters = {
				category: 'security',
				severity: 'critical',
				resultStatus: 'failed',
				sessionId: 'session-1',
				membershipId: 'membership-1',
				roleId: 'role-1',
				actorType: 'admin'
			}
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			countDocumentsMock.mockResolvedValue(0)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				'payload.__auditMeta.category': 'security',
				'payload.__auditMeta.severity': 'critical',
				'payload.__auditMeta.resultStatus': 'failed',
				'user.sessionId': 'session-1',
				'user.membershipId': 'membership-1',
				'user.roleId': 'role-1',
				'user.actorType': 'admin'
			})
		})

		it('should filter by resourceType', async () => {
			const filters: AuditFilters = { resourceType: 'user' }
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			countDocumentsMock.mockResolvedValue(3)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				'resource.resourceType': 'user'
			})
		})

		it('should filter with all possible filter fields', async () => {
			const filters: AuditFilters = {
				id: 'audit-1',
				action: 'user.created',
				jobId: 'job-123',
				ip: '192.168.1.1',
				userId: 'user-456',
				userEmail: 'test@example.com',
				organizationId: 'org-789',
				resourceType: 'user',
				resourceId: 'res-999'
			}
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			countDocumentsMock.mockResolvedValue(1)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				_id: 'audit-1',
				action: 'user.created',
				jobId: 'job-123',
				ip: '192.168.1.1',
				'user.userId': 'user-456',
				'user.userEmail': 'test@example.com',
				'user.organizationId': 'org-789',
				'resource.resourceType': 'user',
				'resource.resourceId': 'res-999'
			})
		})

		it('should filter by date range', async () => {
			const startDate = new Date('2026-01-01')
			const endDate = new Date('2026-01-31')
			const filters: AuditFilters = { startDate, endDate }
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			countDocumentsMock.mockResolvedValue(5)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				timestamp: { $gte: startDate, $lte: endDate }
			})
		})

		it('should filter by startDate only', async () => {
			const startDate = new Date('2026-01-01')
			const filters: AuditFilters = { startDate }
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			countDocumentsMock.mockResolvedValue(3)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				timestamp: { $gte: startDate }
			})
		})

		it('should filter by endDate only', async () => {
			const endDate = new Date('2026-01-31')
			const filters: AuditFilters = { endDate }
			const pagination = {
				page: 1,
				limit: 10,
				skip: 0,
				sortBy: 'timestamp',
				sortOrder: 'desc' as const
			}

			countDocumentsMock.mockResolvedValue(4)
			mockFindChain.toArray.mockResolvedValue([])

			await repository.find(filters, pagination)

			expect(collectionMock.find).toHaveBeenCalledWith({
				timestamp: { $lte: endDate }
			})
		})

		it('should return empty result on error', async () => {
			const error = new Error('Query failed')
			findMock.mockImplementation(() => {
				throw error
			})

			const result = await repository.find(
				{},
				{
					page: 1,
					limit: 10,
					skip: 0,
					sortBy: 'timestamp',
					sortOrder: 'desc'
				}
			)

			expect(result.items).toEqual([])
			expect(result.pagination.totalItems).toBe(0)
			expect(loggerMock.error).toHaveBeenCalled()
		})
	})
})
