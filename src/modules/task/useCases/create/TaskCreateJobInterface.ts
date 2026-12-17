import { JobInterface } from '@/types/job/JobInterface'
import { TaskStatus } from '../../entities/Task'

export interface TaskCreateJobInterface extends JobInterface {
	getData(): {
		title: string
		description?: string | null
		status?: TaskStatus
		dueDate?: Date | null
	}
}
