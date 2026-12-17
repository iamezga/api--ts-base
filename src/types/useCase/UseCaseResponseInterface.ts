/**
 * A `Set-Cookie` instruction a use case asks the HTTP layer to apply.
 * Use cases never touch `res` directly — they declare cookies here and
 * `sendJsonMiddleware` translates them into `res.cookie()` calls.
 */
export interface ResponseCookie {
	name: string
	value: string
	options?: {
		maxAge?: number
		expires?: Date
		path?: string
		httpOnly?: boolean
		secure?: boolean
		sameSite?: 'lax' | 'strict' | 'none'
	}
}

/**
 * @interface UseCaseResponseInterface
 * @description Defines the standard return interface for all use cases.
 * This interface is generic, allowing the 'data' payload and 'metadata' to be strongly typed
 * for each specific use case, while 'Record<string, unknown>' serves as the default.
 *
 * @template TData - The type of the 'data' payload. Defaults to Record<string, unknown>.
 * @template TMetadata - The type of the 'metadata' payload. Defaults to Record<string, unknown>.
 */
export interface UseCaseResponseInterface<
	TData = Record<string, unknown>,
	TMetadata = Record<string, unknown>
> {
	/**
	 * The main data payload of the use case's response.
	 */
	data: TData
	/**
	 * Optional extra or related metadata for the response (e.g., pagination details, status messages).
	 */
	metadata?: TMetadata
	/**
	 * Optional cookies to set on the HTTP response (e.g., refresh token).
	 */
	cookies?: ResponseCookie[]
}
