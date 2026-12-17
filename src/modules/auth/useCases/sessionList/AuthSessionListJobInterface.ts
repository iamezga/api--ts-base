import { JobInterface } from '@/types/job/JobInterface'

export interface AuthSessionListItem {
	sessionId: string
	isCurrent: boolean
	sessionStartTime: number
	lastActivity: number
	maxSessionTime: number
	maxInactiveTime: number
	ip?: string
	userAgent?: string
}

export interface AuthSessionListJobInterface extends JobInterface {
	getData(): Record<string, never>
}
