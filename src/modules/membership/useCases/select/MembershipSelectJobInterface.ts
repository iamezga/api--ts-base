import { JobInterface } from '@/types/job/JobInterface'

export interface MembershipSelectJobInterface extends JobInterface {
	getData(): {
		id: string
	}
}
