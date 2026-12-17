import { parseCookieHeader } from './cookies'

describe('parseCookieHeader', () => {
	it('should return an empty object for missing or empty header', () => {
		expect(parseCookieHeader(undefined)).toEqual({})
		expect(parseCookieHeader('')).toEqual({})
	})

	it('should parse a single cookie', () => {
		expect(parseCookieHeader('refresh_token=abc')).toEqual({
			refresh_token: 'abc'
		})
	})

	it('should parse multiple cookies separated by semicolons', () => {
		expect(parseCookieHeader('a=1; b=two; refresh_token=xyz; c=3')).toEqual({
			a: '1',
			b: 'two',
			refresh_token: 'xyz',
			c: '3'
		})
	})

	it('should trim whitespace around names and values', () => {
		expect(parseCookieHeader('  a = 1 ;  b= 2  ')).toEqual({ a: '1', b: '2' })
	})

	it('should URI-decode cookie values', () => {
		expect(parseCookieHeader('token=a%2Eb%3Dc')).toEqual({
			token: 'a.b=c'
		})
	})

	it('should keep raw value when URI decoding fails', () => {
		expect(parseCookieHeader('bad=%E0%A4%A')).toEqual({ bad: '%E0%A4%A' })
	})

	it('should skip malformed segments', () => {
		expect(
			parseCookieHeader('no-equals-sign; =novalue; good=ok; ;trailing=')
		).toEqual({ good: 'ok', trailing: '' })
	})
})
