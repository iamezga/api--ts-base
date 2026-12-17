import { JobInterface } from '@/types/job/JobInterface'
import { TaskStatus } from '../../entities/Task'

export interface TaskUpdateJobInterface extends JobInterface {
	getData(): {
		id: string
		title?: string
		description?: string | null
		status?: TaskStatus
		dueDate?: Date | null
	}
}
