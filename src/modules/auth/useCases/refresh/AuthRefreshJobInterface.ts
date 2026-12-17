import { JobInterface } from '@/types/job/JobInterface'

/**
 * @interface AuthRefreshJobInterface
 * @description Job interface for the token-refresh use case.
 * Takes no payload — the refresh credential arrives via the httpOnly
 * `refresh_token` cookie parsed into `job.meta.cookies`.
 */
export interface AuthRefreshJobInterface extends JobInterface {
	/**
	 * Returns empty data object as the refresh token comes from the cookie.
	 * @returns {{}} Empty object
	 */
	getData(): Record<string, never>
}
