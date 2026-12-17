import { JobInterface } from '@/types/job/JobInterface'

export interface AuthSessionRevokeJobInterface extends JobInterface {
	getData(): {
		sessionId: string
	}
}
