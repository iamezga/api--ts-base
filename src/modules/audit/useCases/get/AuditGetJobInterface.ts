import { JobInterface } from '@/types/job/JobInterface'

export interface AuditGetJobInterface extends JobInterface {
	getData(): {
		id: string
	}
}
