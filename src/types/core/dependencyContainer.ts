import { RepositoryManager } from '@/core/repositoryManager'
import { DatabaseManager } from '@/infrastructure/databaseManager'
import { AuditService } from '@/services/auditService'
import { Config } from '@/services/config'
import { JobService } from '@/services/jobService'
import { ValidationService } from '@/services/validationService'
import { EmailServiceInterface } from '@/types/services'
import { TransactionRunner } from '@/types/services/TransactionRunner'
import { UtilityMap } from '@/utils'
import { Logger } from 'pino'
import { Argon2, JWT, MS } from '../libs'

export interface Services {
	auditService: AuditService
	jobService: JobService
	emailService: EmailServiceInterface
	transactionRunner: TransactionRunner
}
export interface Libs {
	crypto: typeof import('crypto')
	argon2: Argon2
	jwt: JWT
	ms: MS
}

export interface DependencyContainer {
	config: Config
	validator: ValidationService
	logger: Logger
	databaseManager: DatabaseManager
	repositoryManager: RepositoryManager
	services: Services
	libs: Libs
	utils: UtilityMap
}
