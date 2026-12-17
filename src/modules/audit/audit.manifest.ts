import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS,
	STABLE_USE_CASE_IDS
} from '@/core/registry'
import { AuditGetUseCase } from './useCases/get/AuditGetUseCase'
import { auditGetUseCaseRules } from './useCases/get/auditGetUseCaseRules'
import { AuditListUseCase } from './useCases/list/AuditListUseCase'
import { auditListUseCaseRules } from './useCases/list/auditListUseCaseRules'
import { MongoAuditRepository } from './repository/MongoAuditRepository'
import { PostgresAuditRepository } from './repository/PostgresAuditRepository'

export const auditManifest = defineModule({
	key: 'audit',
	kind: 'domain',
	audience: 'tenant',
	consumes: [],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.audit.get,
			handler: AuditGetUseCase,
			rules: auditGetUseCaseRules,
			permission: 'audit.get'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.audit.list,
			handler: AuditListUseCase,
			rules: auditListUseCaseRules,
			permission: 'audit.list'
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.audit,
			provider: 'mongo',
			select: config => config.get('audit.provider') === 'mongo',
			create: (client, container) => new MongoAuditRepository(client, container)
		}),
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.audit,
			provider: 'postgres',
			select: config => config.get('audit.provider') === 'postgres',
			create: (client, container) =>
				new PostgresAuditRepository(client, container)
		})
	]
})
