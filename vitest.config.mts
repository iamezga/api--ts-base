import { fileURLToPath } from 'node:url'
import { coverageConfigDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
	resolve: {
		tsconfigPaths: true,
		alias: {
			'@': fileURLToPath(new URL('./src', import.meta.url))
		}
	},
	test: {
		environment: 'node',
		globals: true,
		include: ['src/**/*.test.ts'],
		setupFiles: ['src/setupTests.vitest.ts'],
		coverage: {
			provider: 'v8',
			reporter: ['text', 'lcov', 'html'],
			exclude: [
				...coverageConfigDefaults.exclude,
				'src/generated/**',
				'src/test-utils/**'
			]
		}
	}
})
