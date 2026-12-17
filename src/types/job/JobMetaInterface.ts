export interface JobMetaInterface {
	[key: string]: unknown
	timestamp: number
	method: string
	url: string
	ip?: string
	userAgent?: string
	referer?: string
	origin?: string
	/** Client's IANA timezone (e.g., 'Europe/Madrid') from X-Timezone header. */
	timezone?: string
	/** Active session ID, populated by authMiddleware from the session store. */
	sessionId?: string
	/** Parsed Cookie header as name/value pairs (untrusted client input). */
	cookies?: Record<string, string>
	/** Origin of the job execution. */
	executionSource?: 'http' | 'worker' | 'scheduler' | 'system'
	/** Actor type that triggered the job. */
	initiatedBy?: 'user' | 'anonymous' | 'system'
}
