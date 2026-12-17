import { config } from '@/services/config'
import pino from 'pino'

const pinoConfig: pino.LoggerOptions = {
	level: config.get('log.level'),

	transport:
		config.get('env') === 'development' || config.get('env') === 'test'
			? {
					target: 'pino-pretty',
					options: {
						colorize: true,
						translateTime: 'SYS:HH:MM:ss Z',
						ignore: 'pid,hostname'
					}
				}
			: undefined,

	base: {
		app: config.get('appName')
	},
	redact: {
		paths: ['req.headers.authorization', 'body.password'],
		censor: '[REDACTED]'
	}
}

/** Shared pino logger instance used application-wide. */
const logger = pino(pinoConfig)
export default logger
