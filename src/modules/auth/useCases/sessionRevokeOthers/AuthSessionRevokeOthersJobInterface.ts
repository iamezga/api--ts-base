import { JobInterface } from '@/types/job/JobInterface'

export interface AuthSessionRevokeOthersJobInterface extends JobInterface {
	getData(): Record<string, never>
}
