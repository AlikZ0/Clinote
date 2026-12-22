/** Mail the API sends about the account itself: password resets and backups. */
import { createHash, randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { DEFAULT_NOTIFICATION_PREFERENCES } from '@clinote/types'
import { buildApp } from '../app'
import { loadEnv } from '../env'
import type { Storage } from '../storage'
import { createMemoryObjectStore } from '../storage/objects'
import { closeTestStorage, createTestStorage } from '../test/storage'
import { createMemoryEmailSender, type EmailSender } from './senders'

const ADDRESS = 'mail@example.com'
let app: FastifyInstance
let storage: Storage
let email: ReturnType<typeof createMemoryEmailSender>

async function start(sender: EmailSender) {
  app = await buildApp({
    env: loadEnv({
      NODE_ENV: 'test',
      JWT_SECRET: 'x'.repeat(32),
      WEB_ORIGIN: 'https://app.example.com',
    } as NodeJS.ProcessEnv),
    storage,
    email: sender,
    objects: createMemoryObjectStore(),
  })
}

const post = (url: string, payload: object, token?: string) =>
  app.inject({
    method: 'POST',
    url: `/api/v1${url}`,
    payload,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  })

async function register() {
  const body = (
    await post('/auth/register', { email: ADDRESS, password: 'correct horse battery staple' })
  ).json()
  return { id: body.user.id as string, token: body.tokens.accessToken as string }
}

beforeEach(async () => {
  storage = await createTestStorage()
  email = createMemoryEmailSender()
  await start(email)
})
afterEach(async () => {
  await app.close()
})
afterAll(closeTestStorage)

describe('forgotten passwords', () => {
  it('emails a link that works, then says the password changed', async () => {
    await register()
    expect((await post('/auth/forgot-password', { email: ADDRESS })).statusCode).toBe(202)
    await vi.waitFor(() => expect(email.sent).toHaveLength(1))

    const link = new URL(email.sent[0]!.text.match(/https:\S+/)![0])
    expect(link.origin + link.pathname).toBe('https://app.example.com/auth/reset-password')

    const password = 'another long enough password'
    const reset = await post('/auth/reset-password', {
      token: link.searchParams.get('token'),
      password,
    })
    expect(reset.statusCode).toBe(204)
    expect((await post('/auth/login', { email: ADDRESS, password })).statusCode).toBe(200)

    await vi.waitFor(() => expect(email.sent).toHaveLength(2))
    expect(email.sent[1]!.subject).toContain('Security alert')
  })

  it('answers the same when mail is down as when there is no account', async () => {
    await app.close()
    await start({ send: () => Promise.reject(new Error('smtp down')) })
    await register()

    const known = await post('/auth/forgot-password', { email: ADDRESS })
    const unknown = await post('/auth/forgot-password', { email: 'nobody@example.com' })
    expect([known.statusCode, known.body]).toEqual([unknown.statusCode, unknown.body])
  })
})

describe('backup results', () => {
  async function failedBackup(wantsMail: boolean): Promise<string> {
    const account = await register()
    await storage.stores.subscriptions.upsert({
      userId: account.id,
      planId: 'pro',
      status: 'active',
      currentPeriodEnd: null,
    })
    await storage.stores.notificationPreferences.put(account.id, {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      backup: {
        completed: { push: false, email: false },
        failed: { push: false, email: wantsMail },
      },
    })
    const deviceId = randomUUID()
    await post('/devices', { id: deviceId, name: 'Desk', platform: 'web' }, account.token)
    const checksum = createHash('sha256').update('x').digest('hex')
    const init = await post(
      '/backups/init',
      {
        deviceId,
        sizeBytes: 1,
        checksum,
        wrappedDek: { iv: 'AAAA', key: 'AAAA' },
        appVersion: '1',
        databaseVersion: 1,
      },
      account.token,
    )
    expect(init.statusCode).toBe(201)
    // Nothing was uploaded, so completing it fails.
    const { backupId } = init.json()
    await post(`/backups/${backupId}/complete`, { checksum }, account.token)
    return backupId
  }

  const statusOf = async (id: string) => (await storage.stores.backups.findById(id))?.emailStatus

  it('emails a failure and records that it was sent', async () => {
    const id = await failedBackup(true)
    await vi.waitFor(async () => expect(await statusOf(id)).toBe('sent'))
    expect(email.sent.map((message) => message.subject)).toEqual(['Backup failed'])
  })

  it('stays quiet for somebody who turned it off', async () => {
    const id = await failedBackup(false)
    await vi.waitFor(async () => expect(await statusOf(id)).toBe('skipped'))
    expect(email.sent).toHaveLength(0)
  })
})
