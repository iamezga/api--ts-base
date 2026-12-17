import { JobInterface } from '@/types/job/JobInterface'

export interface TaskGetJobInterface extends JobInterface {
	getData(): { id: string }
}
