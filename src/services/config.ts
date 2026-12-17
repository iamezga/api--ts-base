import { DATABASE_PROVIDER_NAMES } from '@/infrastructure/providers/providerNames'
import { QUEUE_PROVIDER_NAMES } from '@/infrastructure/queueProviders/providerNames'
import { EMAIL_PROVIDER_NAMES } from '@/services/email/providers/providerNames'
import convict from 'convict'

convict.addFormat({
	name: 'databaseProviders',
	// Convict only invokes custom coercers for string values (env vars),
	// so the input is always a string here.
	coerce: (value: string) =>
		value
			.split(',')
			.map(provider => provider.trim())
			.filter(Boolean),
	validate: (value: unknown) => {
		if (!Array.isArray(value)) {
			throw new Error('database.providers must be an array')
		}

		const unknownProviders = value.filter(
			provider =>
				typeof provider !== 'string' ||
				!(DATABASE_PROVIDER_NAMES as readonly string[]).includes(provider)
		)
		if (unknownProviders.length > 0) {
			throw new Error(
				`Unknown database provider "${String(unknownProviders.join(', '))}". Available providers: ${DATABASE_PROVIDER_NAMES.join(', ')}`
			)
		}
	}
})

export const config = convict({
	appName: {
		format: String,
		env: 'APP_NAME',
		default: 'my-app-name'
	},
	env: {
		format: ['production', 'development', 'test'],
		default: 'development',
		env: 'NODE_ENV'
	},
	port: {
		format: 'port',
		default: 5000,
		env: 'PORT',
		arg: 'port'
	},
	log: {
		level: {
			doc: 'Pino log level. Defaults to info; overridden to debug outside production when LOG_LEVEL is unset.',
			format: ['fatal', 'error', 'warn', 'info', 'debug', 'trace'],
			default: 'info',
			env: 'LOG_LEVEL'
		}
	},
	front: {
		url: {
			doc: 'Frontend application URL for emails and redirects',
			format: String,
			env: 'FRONT_URL',
			default: 'http://localhost:3000'
		}
	},
	express: {
		requestBodySize: {
			format: String,
			env: 'EXPRESS_REQUEST_BODY_SIZE',
			default: '50mb'
		},
		corsOrigin: {
			doc: 'Origin domain for cors',
			format: String,
			env: 'EXPRESS_CORS_ORIGIN',
			default: '*'
		}
	},
	sentry: {
		dsn: {
			format: String,
			env: 'SENTRY_DSN',
			default: ''
		},
		tracesSampleRate: {
			format: Number,
			env: 'SENTRY_TRACES_SAMPLE_RATE',
			default: 1.0
		},
		profilesSampleRate: {
			format: Number,
			env: 'SENTRY_PROFILES_SAMPLE_RATE',
			default: 1.0
		}
	},
	database: {
		/** List of active database providers for this project. Order is not relevant. */
		providers: {
			format: 'databaseProviders',
			default: ['postgres', 'redis', 'mongo'],
			env: 'DATABASE_PROVIDERS'
		},
		mongo: {
			url: {
				doc: 'MongoDB connection URL.',
				format: String,
				default: '',
				env: 'MONGO_URL',
				sensitive: true
			},
			db: {
				doc: 'MongoDB db name.',
				format: String,
				default: '',
				env: 'MONGO_DB_NAME',
				sensitive: true
			}
		},
		postgres: {
			url: {
				doc: 'PostgreSQL connection URL.',
				format: String,
				default: '',
				env: 'POSTGRES_URL',
				sensitive: true
			}
		},
		redis: {
			host: {
				doc: 'Redis host.',
				format: String,
				default: 'localhost',
				env: 'REDIS_HOST'
			},
			port: {
				doc: 'Redis port.',
				format: Number,
				default: 6379,
				env: 'REDIS_PORT'
			},
			password: {
				doc: 'Redis password.',
				format: String,
				default: '',
				env: 'REDIS_PASSWORD',
				sensitive: true
			},
			db: {
				doc: 'Redis DB index.',
				format: Number,
				default: 0,
				env: 'REDIS_DB'
			}
		}
	},
	audit: {
		provider: {
			doc: 'Audit repository provider. Must be a configured database provider with an eligible audit binding; set via env AUDIT_PROVIDER',
			format: String,
			env: 'AUDIT_PROVIDER',
			default: ''
		}
	},
	queue: {
		provider: {
			doc: 'Queue system provider.',
			format: [...QUEUE_PROVIDER_NAMES],
			default: 'bullmq',
			env: 'QUEUE_PROVIDER'
		}
	},
	email: {
		provider: {
			format: [...EMAIL_PROVIDER_NAMES],
			default: 'log',
			env: 'EMAIL_PROVIDER'
		},
		supportEmail: {
			format: String,
			default: 'support@example.com',
			env: 'SUPPORT_EMAIL'
		},
		nodemailer: {
			runEmailIntegrationTests: {
				format: Boolean,
				default: false,
				env: 'RUN_EMAIL_INTEGRATION_TESTS'
			},
			host: {
				format: String,
				default: '',
				env: 'SMTP_HOST'
			},
			port: {
				format: 'port',
				default: 587,
				env: 'SMTP_PORT'
			},
			secure: {
				format: Boolean,
				default: false,
				env: 'SMTP_SECURE'
			},
			auth: {
				user: {
					format: String,
					default: '',
					env: 'SMTP_USER'
				},
				pass: {
					format: String,
					default: '',
					env: 'SMTP_PASS',
					sensitive: true
				}
			},
			from: {
				format: String,
				default: 'noreply@example.com',
				env: 'SMTP_FROM'
			}
		}
	},
	jwt: {
		secret: {
			format: String,
			env: 'JWT_SECRET',
			default: ''
		},
		accessExpiresIn: {
			format: String,
			env: 'JWT_ACCESS_EXPIRES_IN',
			default: '15m'
		},
		expiresIn: {
			format: String,
			env: 'JWT_EXPIRES_IN',
			default: '7 days'
		},
		passwordRecoverExpiresIn: {
			format: String,
			env: 'JWT_PASSWORD_RECOVER_EXPIRES_IN',
			default: '1 hour'
		}
	}
})

config.validate({ allowed: 'strict' })

if (!process.env.LOG_LEVEL && config.get('env') !== 'production') {
	config.set('log.level', 'debug')
}

export type Config = typeof config
