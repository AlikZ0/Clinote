import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@clinote/shared'
import { sha256Hex, type Bytes } from '@clinote/crypto'
import type { ApiClient, RequestOptions } from '~/api/client'
import type { LocalCore } from '~/database'
import { createTestCore, draftClient, fakeImage } from '../test/factories'
import { FakeSyncServer } from '../test/fakeServer'
import { createKeyMaterial, type EnvelopeCipher } from './encryption'
import { ExportService } from './exportService'
import { FileTransferService, type FileTransferOptions } from './fileTransferService'
import { SyncEngine } from './syncEngine'

/** The API and the object store together, with the rules the real ones apply. */
class FakeCloud {
  readonly stored = new Map<string, Uint8Array>()
  readonly pending = new Map<string, { fileId: string; checksum: string; bytes?: Uint8Array }>()
  readonly calls: { path: string; workspaceId?: string | null }[] = []
  full = false
  offline = false

  constructor() {
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (this.offline) throw new TypeError('Failed to fetch')
      const id = url.split('/').pop() as string
      if (init?.method === 'PUT') {
        this.pending.get(id)!.bytes = init.body as unknown as Uint8Array
        return new Response(null, { status: 200 })
      }
      return new Response(this.stored.get(id) as unknown as BodyInit)
    })
  }

  api(): ApiClient {
    const request = async (path: string, options: RequestOptions = {}) => {
      this.calls.push({ path, workspaceId: options.workspaceId })
      const body = options.body as { fileIds: string[]; checksum: string }
      if (path === '/sync/files/status') {
        return { stored: body.fileIds.filter((id) => this.stored.has(id)) }
      }
      if (path === '/sync/files/delete') {
        for (const id of body.fileIds) this.stored.delete(id)
        return undefined
      }
      const [, , , id = '', action] = path.split('/')
      if (action === 'upload') {
        if (this.stored.has(id)) return { uploadId: null, upload: null }
        if (this.full) throw new AppError('storage_limit_reached')
        const uploadId = crypto.randomUUID()
        this.pending.set(uploadId, { fileId: id, checksum: body.checksum })
        return { uploadId, upload: { url: `fake://${uploadId}`, headers: {} } }
      }
      if (action === 'download') {
        if (!this.stored.has(id)) throw new AppError('not_found')
        return { url: `fake://${id}` }
      }
      const upload = this.pending.get(path.split('/')[4] as string)!
      if ((await sha256Hex(upload.bytes as Bytes)) !== upload.checksum) {
        throw new AppError('validation_failed')
      }
      this.stored.set(upload.fileId, upload.bytes!)
      return { stored: true }
    }
    return { request } as unknown as ApiClient
  }
}

let cloud: FakeCloud
let relay: FakeSyncServer
let cipher: EnvelopeCipher
let deviceA: LocalCore
let deviceB: LocalCore

beforeEach(async () => {
  cloud = new FakeCloud()
  relay = new FakeSyncServer()
  cipher = (await createKeyMaterial('correct horse battery staple')).cipher
  deviceA = await createTestCore()
  deviceB = await createTestCore()
})

afterEach(() => {
  vi.unstubAllGlobals()
  deviceA.close()
  deviceB.close()
})

const transfers = (core: LocalCore, options: Partial<FileTransferOptions> = {}) =>
  new FileTransferService(core, cloud.api(), cipher, {
    workspaceId: null,
    canWrite: true,
    ...options,
  })

async function addFile(core: LocalCore, content = 'x-ray-bytes') {
  const client = await core.clients.create(draftClient())
  return core.files.addFile({ clientId: client.id, name: 'xray.jpg', original: fakeImage(content) })
}

/** Records only, the way a second device learns that a file exists. */
async function syncRecords(): Promise<void> {
  await new SyncEngine(deviceA, relay.transport(), cipher).syncOnce()
  await new SyncEngine(deviceB, relay.transport(), cipher).syncOnce()
}

describe('file transfer', () => {
  it('carries the contents of a file to another device', async () => {
    const file = await addFile(deviceA)
    await syncRecords()

    expect(await transfers(deviceA).run()).toMatchObject({ sent: 1, received: 0 })
    const arrived: string[] = []
    const outcome = await transfers(deviceB, { onArrived: (id) => arrived.push(id) }).run()

    expect(outcome).toMatchObject({ sent: 0, received: 1 })
    const copy = await deviceB.files.getOriginal(file.id)
    expect(await copy.text()).toBe('x-ray-bytes')
    expect(copy.type).toBe('image/jpeg')
    expect(arrived).toEqual([file.id])
  })

  it('stores nothing the server can read, and tells it no digest of the original', async () => {
    const file = await addFile(deviceA, 'a recognisable picture')
    await transfers(deviceA).run()

    const [object] = [...cloud.stored.values()]
    expect(Buffer.from(object!).toString('latin1')).not.toContain('recognisable')
    expect([...cloud.pending.values()][0]!.checksum).not.toBe(file.hash)
  })

  it('has nothing left to ask once everything has moved', async () => {
    await addFile(deviceA)
    await syncRecords()
    await transfers(deviceA).run()
    await transfers(deviceB).run()

    cloud.calls.length = 0
    await transfers(deviceA).run()
    await transfers(deviceB).run()
    expect(cloud.calls).toEqual([])
  })

  it('waits for a file no device has uploaded yet', async () => {
    const file = await addFile(deviceA)
    await syncRecords()

    expect(await transfers(deviceB).run()).toMatchObject({ received: 0, unavailable: 1 })
    expect(await transfers(deviceB).fetch(file.id)).toBe(false)
  })

  it('leaves large files until somebody opens them', async () => {
    const file = await addFile(deviceA)
    await syncRecords()
    await transfers(deviceA).run()

    expect(await transfers(deviceB).run({ maxDownloadBytes: 5 })).toMatchObject({ received: 0 })
    expect(await transfers(deviceB).fetch(file.id)).toBe(true)
    expect(await deviceB.files.hasBytes(file.id)).toBe(true)
  })

  it('refuses contents that are not what the record describes', async () => {
    const file = await addFile(deviceA)
    await syncRecords()
    await transfers(deviceA).run()
    // Properly encrypted, by somebody with the key, and still the wrong file.
    cloud.stored.set(file.id, await cipher.seal(new TextEncoder().encode('swapped') as Bytes))

    expect(await transfers(deviceB).run()).toMatchObject({ received: 0, unavailable: 1 })
    expect(await deviceB.files.hasBytes(file.id)).toBe(false)
  })

  it('removes the contents of a deleted file from the cloud, once', async () => {
    const file = await addFile(deviceA)
    await transfers(deviceA).run()
    await deviceA.files.softDelete(file.id)

    await transfers(deviceA).run()
    expect(cloud.stored.size).toBe(0)
    cloud.calls.length = 0
    await transfers(deviceA).run()
    expect(cloud.calls).toEqual([])
  })

  it('still receives when the plan has no room to send', async () => {
    await addFile(deviceA)
    await syncRecords()
    await transfers(deviceA).run()
    await addFile(deviceB, 'one too many')
    cloud.full = true

    expect(await transfers(deviceB).run()).toMatchObject({ sent: 0, received: 1, outOfSpace: 1 })
    cloud.full = false
    expect(await transfers(deviceB).run()).toMatchObject({ sent: 1, outOfSpace: 0 })
  })

  it('continues after a lost connection', async () => {
    const file = await addFile(deviceA)
    cloud.offline = true
    await expect(transfers(deviceA).run()).rejects.toMatchObject({ code: 'network_unavailable' })

    cloud.offline = false
    expect(await transfers(deviceA).run()).toMatchObject({ sent: 1 })
    expect(cloud.stored.has(file.id)).toBe(true)
  })

  it('sends nothing for a viewer', async () => {
    await addFile(deviceA)
    expect(await transfers(deviceA, { canWrite: false }).run()).toMatchObject({ sent: 0 })
    expect(cloud.calls).toEqual([])
  })

  it('names its own dataset and stops when another one is opened', async () => {
    await addFile(deviceA, 'one')
    await addFile(deviceA, 'two')
    let switched = false
    const service = transfers(deviceA, {
      workspaceId: 'clinic',
      cancelled: () => switched,
      onProgress: ({ toSend }) => {
        switched = toSend === 1
      },
    })

    expect(await service.run()).toMatchObject({ sent: 1 })
    expect(new Set(cloud.calls.map((call) => call.workspaceId))).toEqual(new Set(['clinic']))
  })
})

describe('exporting on a device that lacks some contents', () => {
  it('exports the rest and says what is missing', async () => {
    await addFile(deviceA)
    await syncRecords()

    const archive = await new ExportService(deviceB, '0.1.0').createArchive()
    expect(archive.missingFiles).toBe(1)
    expect(archive.manifest.counts).toMatchObject({ clients: 1, files: 0 })
  })
})
