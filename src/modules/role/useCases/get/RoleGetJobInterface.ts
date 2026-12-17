import { JobInterface } from '@/types/job/JobInterface'

export interface RoleGetJobInterface extends JobInterface {
	getData(): {
		id: string
	}
}
