import {
	buildClearedRefreshCookie,
	buildRefreshCookie,
	buildRefreshCookieValue,
	generateRefreshToken,
	REFRESH_COOKIE_NAME,
	REFRESH_COOKIE_PATH,
	hashRefreshToken,
	parseRefreshCookieValue,
	refreshTokenHashEquals
} from './refreshToken'

describe('refreshToken utils', () => {
	describe('generateRefreshToken', () => {
		it('should generate unique base64url tokens', () => {
			const a = generateRefreshToken()
			const b = generateRefreshToken()
			expect(a).not.toBe(b)
			expect(a).toMatch(/^[A-Za-z0-9_-]+$/)
			// 48 bytes → 64 base64url chars
			expect(a).toHaveLength(64)
		})
	})

	describe('hashRefreshToken', () => {
		it('should produce a stable SHA-256 hex digest', () => {
			const hash = hashRefreshToken('token-abc')
			expect(hash).toMatch(/^[0-9a-f]{64}$/)
			expect(hashRefreshToken('token-abc')).toBe(hash)
			expect(hashRefreshToken('token-abc ')).not.toBe(hash)
		})
	})

	describe('refreshTokenHashEquals', () => {
		it('should return true for identical hashes', () => {
			const hash = hashRefreshToken('x')
			expect(refreshTokenHashEquals(hash, hash)).toBe(true)
		})

		it('should return false for different hashes', () => {
			expect(
				refreshTokenHashEquals(hashRefreshToken('a'), hashRefreshToken('b'))
			).toBe(false)
		})

		it('should return false for different lengths', () => {
			expect(refreshTokenHashEquals('short', hashRefreshToken('a'))).toBe(false)
		})
	})

	describe('cookie value encode/decode', () => {
		it('should round-trip sessionId and token', () => {
			const value = buildRefreshCookieValue('sess-1', 'tok.en')
			expect(parseRefreshCookieValue(value)).toEqual({
				sessionId: 'sess-1',
				token: 'tok.en'
			})
		})

		it('should return null for missing or malformed values', () => {
			expect(parseRefreshCookieValue(undefined)).toBeNull()
			expect(parseRefreshCookieValue('')).toBeNull()
			expect(parseRefreshCookieValue('nodot')).toBeNull()
			expect(parseRefreshCookieValue('.token')).toBeNull()
			expect(parseRefreshCookieValue('session.')).toBeNull()
		})
	})

	describe('buildRefreshCookie', () => {
		it('should build an httpOnly cookie scoped to the auth path', () => {
			const cookie = buildRefreshCookie('sess-1', 'refresh-tok', 3600)
			expect(cookie.name).toBe(REFRESH_COOKIE_NAME)
			expect(cookie.value).toBe('sess-1.refresh-tok')
			expect(cookie.options).toMatchObject({
				httpOnly: true,
				sameSite: 'lax',
				path: REFRESH_COOKIE_PATH,
				maxAge: 3_600_000
			})
		})
	})

	describe('buildClearedRefreshCookie', () => {
		it('should build an expired cookie with the same name/path', () => {
			const cookie = buildClearedRefreshCookie()
			expect(cookie.name).toBe(REFRESH_COOKIE_NAME)
			expect(cookie.value).toBe('')
			expect(cookie.options?.path).toBe(REFRESH_COOKIE_PATH)
			expect(cookie.options?.expires).toEqual(new Date(0))
		})
	})
})
