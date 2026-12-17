import { JobInterface } from '@/types/job/JobInterface'

export interface PermissionGetJobInterface extends JobInterface {
	getData(): { id: string }
}
