import { JobInterface } from '@/types/job/JobInterface'

export interface ModuleGetJobInterface extends JobInterface {
	getData(): { id: string }
}
