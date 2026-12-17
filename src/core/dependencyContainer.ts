import { buildAuditService } from '@/core/factories/auditServiceFactory'
import { buildEmailService } from '@/core/factories/emailServiceFactory'
import {
	getRepositoryManager,
	RepositoryManager,
	setDependencyContainerForRepositoryManager
} from '@/core/repositoryManager'
import { databaseManager } from '@/infrastructure/databaseManager'
import { config } from '@/services/config'
import { JobService } from '@/services/jobService'
import logger from '@/services/logger'
import { validator } from '@/services/validationService'
import { createPrismaTransactionRunner } from '@/services/transactions/prismaTransactionRunner'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { utils } from '@/utils'
import * as argon2 from 'argon2'
import * as crypto from 'crypto'
import jwt from 'jsonwebtoken'
import ms from 'ms'
import { queueManager } from '../infrastructure/queueManager'

let dependencyContainer: DependencyContainer | null = null
let repositoryManager: RepositoryManager | null = null

/**
 * @function getContainer
 * @description Retrieves the singleton instance of the dependency container.
 *
 * @returns {DependencyContainer} The singleton dependency container instance.
 */
export const getContainer = (): DependencyContainer => {
	if (dependencyContainer) return dependencyContainer

	const baseContainer: Partial<DependencyContainer> = {
		config,
		validator,
		logger,
		databaseManager: databaseManager,
		utils,
		libs: { argon2, jwt, ms, crypto }
	}

	setDependencyContainerForRepositoryManager(
		baseContainer as DependencyContainer
	)

	repositoryManager = getRepositoryManager()
	// Repositories are constructed during getRepositoryManager() with
	// baseContainer, which cannot reference the manager before it exists.
	// Backfill it so repositories that resolve it lazily (e.g. RoleRepository
	// reaching the permission repository) can do so after bootstrap.
	baseContainer.repositoryManager = repositoryManager

	const auditServiceInstance = buildAuditService(repositoryManager.get('audit'))
	const emailService = buildEmailService(config, logger)

	const services = {
		auditService: auditServiceInstance,
		jobService: new JobService(queueManager),
		emailService,
		transactionRunner: createPrismaTransactionRunner(databaseManager)
	}

	dependencyContainer = {
		config,
		validator,
		logger,
		databaseManager: databaseManager,
		repositoryManager,
		utils,
		services,
		libs: { argon2, jwt, ms, crypto }
	}

	return dependencyContainer
}

/**
 * @function getCustomContainer
 * @description Provides a way to get a subset of the container's dependencies via a callback.
 * This is useful for tests or specific scenarios where only a part of the container is needed.
 * @template T
 * @param {(container: DependencyContainer) => T} cb - A callback function that receives the full container and returns a custom object.
 * @returns {T} The object returned by the callback.
 */
export function getCustomContainer<T extends Partial<DependencyContainer>>(
	cb: (container: DependencyContainer) => T
): T {
	return cb(getContainer())
}

/**
 * Test helper: reset the singleton container so tests can start fresh.
 */
export const resetContainer = (): void => {
	dependencyContainer = null
}
