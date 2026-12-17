import { JobInterface } from '@/types/job/JobInterface'

export interface AuthPasswordChangeJobInterface extends JobInterface {
	getData(): {
		currentPassword: string
		newPassword: string
	}
}
