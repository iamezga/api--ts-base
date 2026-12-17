import { AuditRepositoryInterface } from '@/modules/audit/entities/AuditRepositoryInterface'
import { AuditService } from '@/services/auditService'

export const buildAuditService = (
	auditRepository: AuditRepositoryInterface
): AuditService => {
	return new AuditService(auditRepository)
}
