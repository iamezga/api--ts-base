import { JobInterface } from '@/types/job/JobInterface'

export interface MembershipUpdateJobInterface extends JobInterface {
	getData(): {
		id: string
		roleId?: string
		status?: string
		config?: Record<string, unknown>
	}
}
