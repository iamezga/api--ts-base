import { TaskStatus } from './Task'

export interface TaskFilters {
	organizationId?: string
	title?: string
	status?: TaskStatus
}
