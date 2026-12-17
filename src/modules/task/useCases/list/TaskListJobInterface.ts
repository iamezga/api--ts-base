import { JobInterface } from '@/types/job/JobInterface'
import { TaskStatus } from '../../entities/Task'

export interface TaskListJobInterface extends JobInterface {
	getData(): {
		page?: number
		limit?: number
		sortBy?: string
		sortOrder?: 'asc' | 'desc'
		title?: string
		status?: TaskStatus
	}
}
