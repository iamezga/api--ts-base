import { RepositoryInterface } from '@/types/repository/RepositoryInterface'
import { Task, TaskCreateInput, TaskUpdateInput } from './Task'
import { TaskFilters } from './TaskFilters'

export type TaskRepositoryInterface = RepositoryInterface<
	Task,
	TaskCreateInput,
	TaskUpdateInput,
	TaskFilters
>
