import {
	JobScriptContext,
	JobScriptInterface,
	JobScriptPayload
} from '@/types/jobScript/JobScriptInterface'

export class CleanUpOldSessionsJob implements JobScriptInterface {
	public async run(
		payload: JobScriptPayload,
		context: JobScriptContext
	): Promise<unknown> {
		const { logger } = context
		const { olderThanDays = 30 } = payload

		logger.info(
			`Starting cleanup of sessions older than ${olderThanDays} days.`
		)

		// Example: const sessionRepo = container.repositoryManager.get('session');
		// await sessionRepo.deleteSessionsOlderThan(olderThanDays);
		await new Promise(resolve => setTimeout(resolve, 2000)) // Simulate DB work

		logger.info('Session cleanup finished successfully.')
		return {
			success: true,
			cleaned: 123,
			date: new Date().toISOString()
		} // Example result
	}
}
