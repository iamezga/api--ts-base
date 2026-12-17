import { JobInterface } from '@/types/job/JobInterface'

export interface TaskDeleteJobInterface extends JobInterface {
	getData(): { id: string }
}
