/**
 * The whole product on one address, for showing it to somebody (docs/demo.md).
 *
 * Builds the demo bundle, then serves it together with the real API from one
 * process. Everything lives in memory: no Docker, no database, and stopping it
 * leaves nothing behind. It listens on this computer only, because its accounts
 * have a published password and its payments take no money.
 */
import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@clinote/config'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app'
import { loadEnv } from '../env'
import type { EmailSender } from '../notifications'
import { createDemoObjectStore } from './objects'

const PORT = Number(process.env.DEMO_PORT ?? 4000)
const URL_BASE = `http://localhost:${PORT}`
const ROOT = resolve(import.meta.dirname, '../../../..')
const BUNDLE = join(ROOT, 'apps/web/.output-demo/public')

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}

function say(text: string): void {
  process.stdout.write(`${text}\n`)
}

function buildBundle(): void {
  say('Building the app. This takes about a minute…')
  const result = spawnSync('pnpm --filter @clinote/web generate', {
    cwd: ROOT,
    // `pnpm` is a script on Windows, which only a shell can start.
    shell: true,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      NUXT_PUBLIC_DEMO: 'true',
      NUXT_PUBLIC_API_BASE_URL: '/api/v1',
    },
  })
  if (result.status !== 0) throw new Error('The app could not be built.')
}

function serveBundle(path: string, response: ServerResponse): void {
  const candidate = resolve(join(BUNDLE, path))
  const inside = candidate.startsWith(BUNDLE + sep)
  const file =
    inside && existsSync(candidate) && statSync(candidate).isFile()
      ? candidate
      : // Anything else is a screen of the app, not a missing file.
        join(BUNDLE, 'index.html')

  response.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    // A rebuilt demo must not be hidden by yesterday's copy.
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
  })
  createReadStream(file).pipe(response)
}

/** Invitations and reset links have no mailbox to go to, so the terminal is one. */
const terminalMail: EmailSender = {
  async send(message) {
    say(`\n── Mail to ${message.to}: ${message.subject}\n${message.text}\n──`)
  },
}

/** Through the public API, so a demo account is exactly what a real one is. */
async function createAccounts(app: FastifyInstance): Promise<void> {
  for (const { email, role } of DEMO_ACCOUNTS) {
    const registered = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email, password: DEMO_PASSWORD },
    })
    if (registered.statusCode !== 201) throw new Error(`Could not create ${email}.`)
    if (role !== 'owner') continue

    const { tokens } = registered.json<{ tokens: { accessToken: string } }>()
    const paid = await app.inject({
      method: 'POST',
      url: '/api/v1/billing/dev/confirm',
      headers: { authorization: `Bearer ${tokens.accessToken}` },
      payload: { planId: 'business' },
    })
    if (paid.statusCode !== 200) throw new Error('Could not start the Business plan.')
  }
}

if (!process.argv.includes('--no-build')) buildBundle()
if (!existsSync(BUNDLE)) throw new Error('No demo build yet: run `pnpm demo` without --no-build.')

const objects = createDemoObjectStore(`${URL_BASE}/demo-storage`)
const app = await buildApp({
  // Spelled out, never read from the environment: a demo started on a machine
  // that also runs Clinote must not find its way to a real database.
  env: loadEnv({
    NODE_ENV: 'development',
    LOG_LEVEL: 'error',
    WEB_ORIGIN: URL_BASE,
  }),
  objects,
  email: terminalMail,
})
await app.ready()
await createAccounts(app)

const server = createServer((request, response) => {
  const path = decodePath(request.url ?? '/')
  if (path === null) response.writeHead(400).end()
  else if (path.startsWith('/api/')) app.routing(request, response)
  else if (path.startsWith('/demo-storage/')) void objects.handle(request, response)
  else serveBundle(path, response)
})

function decodePath(url: string): string | null {
  try {
    return decodeURIComponent(url.split('?')[0] ?? '/')
  } catch {
    return null
  }
}

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${PORT} is taken. Stop the other program, or set DEMO_PORT.`
      : error,
  )
  process.exit(1)
})

server.listen(PORT, '127.0.0.1', () => {
  say(`\nClinote demo: ${URL_BASE}\n`)
  for (const { role, email } of DEMO_ACCOUNTS) say(`  ${role.padEnd(8)}${email}`)
  say(`  password: ${DEMO_PASSWORD}\n\nCtrl+C stops it and forgets everything on the server.`)
})
