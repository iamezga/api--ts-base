import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

import type { ResponseCookie } from '@/types/useCase/UseCaseResponseInterface'

/**
 * Refresh-token transport helpers.
 *
 * The refresh token is an opaque 384-bit random value delivered exclusively
 * via an httpOnly cookie (`refresh_token`). The API never exposes it in the
 * response body. Only its SHA-256 hash is persisted, inside the Redis session
 * record (`SessionMetadata.refreshTokenHash`), so a database/Redis dump never
 * yields usable tokens.
 *
 * Cookie value format: `${sessionId}.${token}` — sessionId is a UUID and the
 * token is base64url, so the first `.` is an unambiguous separator.
 */

export const REFRESH_COOKIE_NAME = 'refresh_token'
export const REFRESH_COOKIE_PATH = '/api/v1/auth'

/** Generates a new opaque refresh token (48 random bytes, base64url). */
export const generateRefreshToken = (): string =>
	randomBytes(48).toString('base64url')

/** SHA-256 hex digest of a refresh token — what gets stored in the session. */
export const hashRefreshToken = (token: string): string =>
	createHash('sha256').update(token).digest('hex')

/** Constant-time comparison of two hex digests. */
export const refreshTokenHashEquals = (
	presentedHash: string,
	expectedHash: string
): boolean => {
	const presented = Buffer.from(presentedHash, 'utf8')
	const expected = Buffer.from(expectedHash, 'utf8')
	return (
		presented.length === expected.length && timingSafeEqual(presented, expected)
	)
}

/** Encodes sessionId + token into the cookie value. */
export const buildRefreshCookieValue = (
	sessionId: string,
	token: string
): string => `${sessionId}.${token}`

/**
 * Parses a cookie value back into `{ sessionId, token }`.
 * Returns `null` when the format is malformed.
 */
export const parseRefreshCookieValue = (
	value?: string
): { sessionId: string; token: string } | null => {
	if (!value) return null
	const separatorIndex = value.indexOf('.')
	if (separatorIndex <= 0 || separatorIndex === value.length - 1) return null
	return {
		sessionId: value.slice(0, separatorIndex),
		token: value.slice(separatorIndex + 1)
	}
}

const isProduction = process.env.NODE_ENV === 'production'

/** Builds the `Set-Cookie` instruction for a live refresh token. */
export const buildRefreshCookie = (
	sessionId: string,
	token: string,
	maxAgeSeconds: number
): ResponseCookie => ({
	name: REFRESH_COOKIE_NAME,
	value: buildRefreshCookieValue(sessionId, token),
	options: {
		httpOnly: true,
		secure: isProduction,
		sameSite: 'lax',
		path: REFRESH_COOKIE_PATH,
		maxAge: maxAgeSeconds * 1000
	}
})

/** Builds the `Set-Cookie` instruction that expires the refresh cookie. */
export const buildClearedRefreshCookie = (): ResponseCookie => ({
	name: REFRESH_COOKIE_NAME,
	value: '',
	options: {
		httpOnly: true,
		secure: isProduction,
		sameSite: 'lax',
		path: REFRESH_COOKIE_PATH,
		expires: new Date(0)
	}
})
