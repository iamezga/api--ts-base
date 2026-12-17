import { Mocked, vi } from 'vitest'
import { config } from '../services/config'
import { validateConfig } from './configValidator'

vi.mock('../services/config')

describe('configValidator', () => {
	const mockConfig = config as Mocked<typeof config>
	const mockGet = mockConfig.get as unknown as ReturnType<typeof vi.fn>

	beforeEach(() => {
		vi.clearAllMocks()
	})

	describe('validateConfig', () => {
		it('should not throw when audit.provider is in database.providers', () => {
			mockGet.mockImplementation((key: string) => {
				if (key === 'audit.provider') return 'postgres'
				if (key === 'database.providers') return ['postgres', 'mongo']
				if (key === 'jwt.secret') return 'secret'
				if (key === 'jwt.expiresIn') return '1h'
				return undefined
			})

			expect(() => validateConfig()).not.toThrow()
		})

		it('should throw when audit.provider is NOT in database.providers', () => {
			mockGet.mockImplementation((key: string) => {
				if (key === 'audit.provider') return 'redis'
				if (key === 'database.providers') return ['postgres', 'mongo']
				if (key === 'jwt.secret') return 'secret'
				if (key === 'jwt.expiresIn') return '1h'
				return undefined
			})

			expect(() => validateConfig()).toThrow(
				'audit.provider="redis" not in database.providers'
			)
		})

		it('should throw when jwt.secret is missing', () => {
			mockGet.mockImplementation((key: string) => {
				if (key === 'audit.provider') return 'postgres'
				if (key === 'database.providers') return ['postgres']
				if (key === 'jwt.secret') return ''
				if (key === 'jwt.expiresIn') return '1h'
				return undefined
			})

			expect(() => validateConfig()).toThrow(
				'jwt.secret and jwt.expiresIn must be configured'
			)
		})

		it('should throw when jwt.expiresIn is missing', () => {
			mockGet.mockImplementation((key: string) => {
				if (key === 'audit.provider') return 'postgres'
				if (key === 'database.providers') return ['postgres']
				if (key === 'jwt.secret') return 'secret'
				if (key === 'jwt.expiresIn') return ''
				return undefined
			})

			expect(() => validateConfig()).toThrow(
				'jwt.secret and jwt.expiresIn must be configured'
			)
		})

		it('should throw when both jwt.secret and jwt.expiresIn are missing', () => {
			mockGet.mockImplementation((key: string) => {
				if (key === 'audit.provider') return 'postgres'
				if (key === 'database.providers') return ['postgres']
				if (key === 'jwt.secret') return null
				if (key === 'jwt.expiresIn') return null
				return undefined
			})

			expect(() => validateConfig()).toThrow(
				'jwt.secret and jwt.expiresIn must be configured'
			)
		})

		it('should pass with valid configuration', () => {
			mockGet.mockImplementation((key: string) => {
				if (key === 'audit.provider') return 'mongo'
				if (key === 'database.providers') return ['postgres', 'mongo']
				if (key === 'jwt.secret') return 'my-secret-key'
				if (key === 'jwt.expiresIn') return '2h'
				return undefined
			})

			expect(() => validateConfig()).not.toThrow()
		})

		it('should not reject a configured provider without a repository binding', () => {
			// Binding eligibility is repositoryManager's job (manifests are the
			// source of truth); validateConfig only checks config consistency.
			mockGet.mockImplementation((key: string) => {
				if (key === 'audit.provider') return 'redis'
				if (key === 'database.providers') return ['postgres', 'mongo', 'redis']
				if (key === 'jwt.secret') return 'secret'
				if (key === 'jwt.expiresIn') return '1h'
				return undefined
			})

			expect(() => validateConfig()).not.toThrow()
		})

		describe('production hardening', () => {
			const mockProdConfig = (
				jwtSecret: string,
				corsOrigin = 'https://app.example.com'
			) => {
				mockGet.mockImplementation((key: string) => {
					if (key === 'audit.provider') return 'postgres'
					if (key === 'database.providers') return ['postgres']
					if (key === 'jwt.secret') return jwtSecret
					if (key === 'jwt.expiresIn') return '1h'
					if (key === 'env') return 'production'
					if (key === 'express.corsOrigin') return corsOrigin
					return undefined
				})
			}

			it('should pass in production with a real secret and explicit CORS origin', () => {
				mockProdConfig('a'.repeat(64))

				expect(() => validateConfig()).not.toThrow()
			})

			it('should throw in production when jwt.secret is the .env.example placeholder', () => {
				mockProdConfig('my_super_secret')

				expect(() => validateConfig()).toThrow(
					'jwt.secret must be a real secret in production'
				)
			})

			it('should throw in production when jwt.secret is shorter than 32 chars', () => {
				mockProdConfig('short-but-not-placeholder-123')

				expect(() => validateConfig()).toThrow(
					'jwt.secret must be a real secret in production'
				)
			})

			it('should throw in production when express.corsOrigin is "*"', () => {
				mockProdConfig('a'.repeat(64), '*')

				expect(() => validateConfig()).toThrow(
					"express.corsOrigin='*' is not allowed in production"
				)
			})

			it('should not apply production checks outside production', () => {
				mockGet.mockImplementation((key: string) => {
					if (key === 'audit.provider') return 'postgres'
					if (key === 'database.providers') return ['postgres']
					if (key === 'jwt.secret') return 'my_super_secret'
					if (key === 'jwt.expiresIn') return '1h'
					if (key === 'env') return 'development'
					if (key === 'express.corsOrigin') return '*'
					return undefined
				})

				expect(() => validateConfig()).not.toThrow()
			})
		})
	})
})
