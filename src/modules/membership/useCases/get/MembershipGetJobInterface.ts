import { JobInterface } from '@/types/job/JobInterface'

export interface MembershipGetJobInterface extends JobInterface {
	getData(): {
		id: string
	}
}
