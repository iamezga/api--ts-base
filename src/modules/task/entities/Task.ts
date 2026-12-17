export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'

export interface Task {
	id: string
	organizationId: string
	title: string
	description: string | null
	status: TaskStatus
	dueDate: Date | null
	createdAt: Date
	updatedAt: Date
	deletedAt: Date | null
}

export interface TaskCreateInput {
	organizationId: string
	title: string
	description?: string | null
	status?: TaskStatus
	dueDate?: Date | null
}

export interface TaskUpdateInput {
	title?: string
	description?: string | null
	status?: TaskStatus
	dueDate?: Date | null
	deletedAt?: Date | null
}
