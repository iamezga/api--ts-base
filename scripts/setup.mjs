import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const envExample = resolve(root, '.env.example')
const envFile = resolve(root, '.env')

const run = (command, args) =>
	new Promise((resolvePromise, reject) => {
		const child = spawn(command, args, {
			cwd: root,
			stdio: 'inherit',
			env: process.env
		})
		child.on('error', reject)
		child.on('exit', code => {
			if (code === 0) resolvePromise()
			else
				reject(
					new Error(`${command} ${args.join(' ')} exited with code ${code}`)
				)
		})
	})

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx'

if (!existsSync(envFile)) {
	copyFileSync(envExample, envFile)
	console.log('Created .env from .env.example')
}

// Ensure JWT_SECRET is a real generated value, not the .env.example
// placeholder. Production startup rejects placeholders (see
// src/core/configValidator.ts), so generate one on first setup and when
// upgrading an existing .env that still has the placeholder.
const PLACEHOLDER_JWT_SECRET = 'my_super_secret'
const envBeforeJwt = readFileSync(envFile, 'utf8')
const jwtMatch = envBeforeJwt.match(/^JWT_SECRET=(.*)$/m)
const currentJwtSecret = jwtMatch ? jwtMatch[1].replace(/^"|"$/g, '') : ''
if (!currentJwtSecret || currentJwtSecret === PLACEHOLDER_JWT_SECRET) {
	const generated = randomBytes(48).toString('hex')
	const updated = envBeforeJwt.includes('JWT_SECRET=')
		? envBeforeJwt.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${generated}`)
		: `${envBeforeJwt.trimEnd()}\nJWT_SECRET=${generated}\n`
	writeFileSync(envFile, updated)
	console.log('Generated a random JWT_SECRET in .env')
}

// --docker: point .env at the services exposed by docker-compose.yml
// (localhost ports). Only empty values are filled — existing configuration
// is never overwritten. Host ports match the compose defaults and can be
// overridden with the same env vars used by docker-compose.yml.
const pgPort = process.env.POSTGRES_HOST_PORT || '5433'
const mongoPort = process.env.MONGO_HOST_PORT || '27018'
const redisPort = process.env.REDIS_HOST_PORT || '6380'
const DOCKER_ENV_DEFAULTS = {
	POSTGRES_URL: `postgresql://api:api@localhost:${pgPort}/api?schema=public`,
	MONGO_URL: `mongodb://localhost:${mongoPort}`,
	MONGO_DB_NAME: 'api',
	REDIS_HOST: 'localhost',
	REDIS_PORT: redisPort,
	// Compose runs the API with NODE_ENV=production, which rejects '*'.
	EXPRESS_CORS_ORIGIN: 'http://localhost:3000'
}

let envContent = readFileSync(envFile, 'utf8')
if (process.argv.includes('--docker')) {
	let patched = envContent
	for (const [key, value] of Object.entries(DOCKER_ENV_DEFAULTS)) {
		const match = patched.match(new RegExp(`^${key}=(.*)$`, 'm'))
		const current = match ? match[1].replace(/^"|"$/g, '') : ''
		const needsValue =
			!current || (key === 'EXPRESS_CORS_ORIGIN' && current === '*')
		if (needsValue) {
			patched = match
				? patched.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`)
				: `${patched.trimEnd()}\n${key}=${value}`
			console.log(`Set ${key} for docker-compose services`)
		}
	}
	if (patched !== envContent) {
		writeFileSync(envFile, patched.endsWith('\n') ? patched : `${patched}\n`)
		envContent = patched
	}
}

const env = Object.create(null)
for (const line of envContent.split(/\r?\n/)) {
	const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
	if (match) env[match[1]] = match[2].replace(/^"|"$/g, '')
}
Object.assign(process.env, env)

await run(npxCommand, ['prisma', 'generate'])
await run(npxCommand, ['prisma', 'migrate', 'deploy'])
await run(npxCommand, ['tsx', 'prisma/seed.ts'])

const port = process.env.PORT || '5000'
const server = spawn(npxCommand, ['tsx', 'src/index.ts'], {
	cwd: root,
	stdio: 'inherit',
	env: process.env
})

const timeoutAt = Date.now() + 30_000
let confirmed = false

while (Date.now() < timeoutAt) {
	try {
		const response = await fetch(`http://127.0.0.1:${port}/docs`)
		if (response.ok) {
			confirmed = true
			break
		}
	} catch {
		// Server may still be initializing.
	}
	await new Promise(resolvePromise => setTimeout(resolvePromise, 500))
}

server.kill('SIGTERM')
if (!confirmed) {
	throw new Error(
		`Server did not become reachable at http://127.0.0.1:${port}/docs`
	)
}
console.log(`Setup complete. API is reachable at http://127.0.0.1:${port}/docs`)
