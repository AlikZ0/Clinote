/**
 * File contents: who may put them there, who may read them, whose plan pays,
 * and what is refused.
 */
import { createHash, randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app'
import { loadEnv } from '../env'
import { deleteAbandonedUploads } from '../notifications'
import type { Storage } from '../storage'
import { createMemoryObjectStore, type MemoryObjectStore } from '../storage/objects'
import { closeTestStorage, createTestStorage } from '../test/storage'

let app: FastifyInstance
let storage: Storage
let objects: MemoryObjectStore

interface Account {
  id: string
  token: string
  deviceId: string
}

const BYTES = Buffer.from('an encrypted x-ray the server cannot look at')
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

function call(
  account: Account,
  method: 'GET' | 'POST',
  path: string,
  payload?: object,
  workspaceId?: string,
) {
  return app.inject({
    method,
    url: `/api/v1${path}`,
    headers: {
      authorization: `Bearer ${account.token}`,
      ...(workspaceId ? { 'x-clinote-workspace': workspaceId } : {}),
    },
    payload,
  })
}

async function register(email: string, planId?: string): Promise<Account> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: { email, password: 'correct horse battery staple' },
  })
  const account = {
    id: response.json().user.id,
    token: response.json().tokens.accessToken,
    deviceId: randomUUID(),
  }
  if (planId) {
    await storage.stores.subscriptions.upsert({
      userId: account.id,
      planId,
      status: 'active',
      currentPeriodEnd: null,
    })
    await registerDevice(account)
  }
  return account
}

const registerDevice = (account: Account) =>
  call(account, 'POST', '/devices', { id: account.deviceId, name: 'Device', platform: 'web' })

function begin(account: Account, fileId: string, workspaceId?: string, bytes = BYTES) {
  return call(
    account,
    'POST',
    `/sync/files/${fileId}/upload`,
    { deviceId: account.deviceId, sizeBytes: bytes.length, checksum: sha256(bytes) },
    workspaceId,
  )
}

/** Stands in for the device's PUT to the signed URL. */
async function land(uploadId: string, bytes = BYTES) {
  const record = await storage.stores.files.findById(uploadId)
  objects.put(record!.objectKey, new Uint8Array(bytes))
}

async function store(account: Account, fileId: string, workspaceId?: string) {
  const { uploadId } = (await begin(account, fileId, workspaceId)).json()
  await land(uploadId)
  return call(account, 'POST', `/sync/files/uploads/${uploadId}/complete`, undefined, workspaceId)
}

async function team(role: string) {
  const owner = await register('anna@example.com', 'business')
  const created = await call(owner, 'POST', '/workspaces', {
    id: randomUUID(),
    name: 'Clinic',
    sealedKey: { senderPublicKey: 'cHVi', salt: 'c2FsdA==', iv: 'aXY=', key: 'a2V5' },
  })
  const workspaceId = created.json().workspace.id as string
  const invite = await call(owner, 'POST', `/workspaces/${workspaceId}/invites`, {
    email: 'boris@example.com',
    role,
  })
  const colleague = await register('boris@example.com')
  await call(colleague, 'POST', '/workspaces/invites/accept', { token: invite.json().token })
  await registerDevice(colleague)
  return { owner, colleague, workspaceId }
}

beforeEach(async () => {
  storage = await createTestStorage()
  objects = createMemoryObjectStore()
  app = await buildApp({
    env: loadEnv({ NODE_ENV: 'test', JWT_SECRET: 'a'.repeat(48) } as NodeJS.ProcessEnv),
    storage,
    objects,
  })
  await app.ready()
})

afterEach(() => app.close())
afterAll(closeTestStorage)

describe('a personal file', () => {
  it('is uploaded, verified, announced and downloaded', async () => {
    const anna = await register('anna@example.com', 'pro')
    const fileId = randomUUID()

    expect((await call(anna, 'GET', `/sync/files/${fileId}/download`)).statusCode).toBe(404)
    expect((await store(anna, fileId)).json()).toEqual({ stored: true })

    const other = randomUUID()
    const status = await call(anna, 'POST', '/sync/files/status', { fileIds: [fileId, other] })
    expect(status.json()).toEqual({ stored: [fileId] })
    const download = await call(anna, 'GET', `/sync/files/${fileId}/download`)
    expect(download.json()).toMatchObject({ checksum: sha256(BYTES) })
  })

  it('is invisible to every other account', async () => {
    const anna = await register('anna@example.com', 'pro')
    const eve = await register('eve@example.com', 'pro')
    const fileId = randomUUID()
    await store(anna, fileId)
    const pending = (await begin(anna, randomUUID())).json().uploadId

    expect((await call(eve, 'GET', `/sync/files/${fileId}/download`)).statusCode).toBe(404)
    expect(
      (await call(eve, 'POST', '/sync/files/status', { fileIds: [fileId] })).json().stored,
    ).toEqual([])
    expect((await call(eve, 'POST', `/sync/files/uploads/${pending}/complete`)).statusCode).toBe(
      404,
    )

    await call(eve, 'POST', '/sync/files/delete', { fileIds: [fileId] })
    expect((await call(anna, 'GET', `/sync/files/${fileId}/download`)).statusCode).toBe(200)
  })

  it('needs a plan with sync, and a device of one’s own', async () => {
    const free = await register('free@example.com')
    expect((await begin(free, randomUUID())).json().error.code).toBe('feature_not_available')

    const anna = await register('anna@example.com', 'pro')
    const forged = await begin({ ...anna, deviceId: randomUUID() }, randomUUID())
    expect(forged.statusCode).toBe(403)
  })

  it('cannot be replaced once stored', async () => {
    const anna = await register('anna@example.com', 'pro')
    const fileId = randomUUID()
    await store(anna, fileId)

    expect((await begin(anna, fileId, undefined, Buffer.from('other'))).json()).toEqual({
      uploadId: null,
      upload: null,
    })
  })

  it('keeps one object when two devices upload the same file at once', async () => {
    const anna = await register('anna@example.com', 'pro')
    const fileId = randomUUID()
    const first = (await begin(anna, fileId)).json().uploadId
    const second = (await begin(anna, fileId)).json().uploadId
    await land(first)
    await land(second)

    for (const id of [first, second]) {
      expect((await call(anna, 'POST', `/sync/files/uploads/${id}/complete`)).statusCode).toBe(200)
    }
    expect(objects.size()).toBe(1)
    expect((await storage.stores.storageUsage.find(anna.id)).bytesUsed).toBe(BYTES.length)
  })

  it('is not kept when it arrives damaged or not at all', async () => {
    const anna = await register('anna@example.com', 'pro')
    const fileId = randomUUID()
    const damaged = (await begin(anna, fileId)).json().uploadId
    await land(damaged, Buffer.alloc(BYTES.length, 1))
    const absent = (await begin(anna, fileId)).json().uploadId

    for (const id of [damaged, absent]) {
      expect((await call(anna, 'POST', `/sync/files/uploads/${id}/complete`)).statusCode).toBe(422)
    }
    expect(objects.size()).toBe(0)
    expect((await call(anna, 'GET', `/sync/files/${fileId}/download`)).statusCode).toBe(404)
  })

  it('takes storage while it exists and gives it back when deleted', async () => {
    const anna = await register('anna@example.com', 'pro')
    const fileId = randomUUID()
    await store(anna, fileId)
    expect((await storage.stores.storageUsage.find(anna.id)).bytesUsed).toBe(BYTES.length)

    const removed = await call(anna, 'POST', '/sync/files/delete', { fileIds: [fileId] })
    expect(removed.statusCode).toBe(204)
    expect(objects.size()).toBe(0)
    expect((await storage.stores.storageUsage.find(anna.id)).bytesUsed).toBe(0)
  })

  it('is refused when the plan has no room, counting uploads in progress', async () => {
    const anna = await register('anna@example.com', 'pro')
    const limit = (await storage.stores.plans.findById('pro'))!.limits.storageBytes!
    await storage.stores.files.create({
      id: randomUUID(),
      userId: anna.id,
      workspaceId: null,
      fileId: randomUUID(),
      objectKey: 'files/almost-everything',
      sizeBytes: limit - 1,
      checksum: 'a'.repeat(64),
      createdAt: new Date().toISOString(),
      completedAt: null,
    })
    expect((await begin(anna, randomUUID())).json().error.code).toBe('storage_limit_reached')
  })

  it('is cleared away when the upload was abandoned', async () => {
    const anna = await register('anna@example.com', 'pro')
    const { uploadId } = (await begin(anna, randomUUID())).json()
    await land(uploadId)
    const deps = { stores: storage.stores, objects }

    expect(await deleteAbandonedUploads(deps)).toEqual({ deleted: 0 })
    const later = new Date(Date.now() + 25 * 3_600_000)
    expect(await deleteAbandonedUploads(deps, later)).toEqual({ deleted: 1 })
    expect(objects.size()).toBe(0)
  })
})

describe('a workspace file', () => {
  it('reaches a colleague and is paid for by the owner', async () => {
    const { owner, colleague, workspaceId } = await team('doctor')
    const fileId = randomUUID()
    expect((await store(colleague, fileId, workspaceId)).statusCode).toBe(200)

    const path = `/sync/files/${fileId}/download`
    expect((await call(owner, 'GET', path, undefined, workspaceId)).statusCode).toBe(200)
    // The same id in the owner's personal dataset is a different file.
    expect((await call(owner, 'GET', path)).statusCode).toBe(404)
    expect((await storage.stores.storageUsage.recalculate(owner.id)).bytesUsed).toBe(BYTES.length)
    expect((await storage.stores.storageUsage.recalculate(colleague.id)).bytesUsed).toBe(0)
  })

  it('can be read but not written or deleted by a viewer', async () => {
    const { owner, colleague, workspaceId } = await team('viewer')
    const fileId = randomUUID()
    await store(owner, fileId, workspaceId)

    const read = await call(
      colleague,
      'GET',
      `/sync/files/${fileId}/download`,
      undefined,
      workspaceId,
    )
    expect(read.statusCode).toBe(200)
    expect((await begin(colleague, randomUUID(), workspaceId)).statusCode).toBe(403)
    const removal = { fileIds: [fileId] }
    expect(
      (await call(colleague, 'POST', '/sync/files/delete', removal, workspaceId)).statusCode,
    ).toBe(403)
  })

  it('does not exist for somebody outside the workspace', async () => {
    const { owner, workspaceId } = await team('doctor')
    const fileId = randomUUID()
    await store(owner, fileId, workspaceId)
    const eve = await register('eve@example.com', 'business')

    const path = `/sync/files/${fileId}/download`
    expect((await call(eve, 'GET', path, undefined, workspaceId)).statusCode).toBe(404)
  })
})
