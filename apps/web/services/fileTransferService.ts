/**
 * Moves the contents of files between devices (docs/sync.md §6).
 *
 * Runs after a sync, never inside one: a two-hundred-megabyte backlog of x-rays
 * must not hold up the appointment somebody just booked. Each file stands on its
 * own, so an interrupted run continues with whatever is left.
 */
import { AppError, toAppError } from '@clinote/shared'
import { sha256Hex, type Bytes } from '@clinote/crypto'
import type { FileMeta } from '@clinote/types'
import type { ApiClient, RequestOptions } from '~/api/client'
import type { LocalCore } from '~/database'
import { createThumbnail } from '~/utils/thumbnails'
import type { EnvelopeCipher } from './encryption'

/**
 * Fetched without being asked for, so that they open with no network. Anything
 * larger waits until somebody opens it: a phone should not fill up on its own.
 */
export const AUTO_DOWNLOAD_BYTES = 10 * 1024 * 1024

/** As many ids as the server takes in one request. */
const ID_BATCH = 500

/** Not fetched again by itself until a reload. Opening the file still tries. */
const damaged = new Set<string>()

export interface FileTransferOptions {
  /** Null for the personal dataset. Fixed for the lifetime of the service. */
  workspaceId: string | null
  /** A viewer receives files and sends none. */
  canWrite: boolean
  /** Stops between files, when the dataset on screen has changed. */
  cancelled?: () => boolean
  onProgress?: (progress: { toSend: number; toReceive: number }) => void
  onArrived?: (fileId: string) => void
}

export interface TransferOutcome {
  sent: number
  received: number
  /** Still only on this device because the plan has no room for them. */
  outOfSpace: number
  /** Not in the cloud yet, or arrived damaged. */
  unavailable: number
}

export class FileTransferService {
  constructor(
    private readonly core: LocalCore,
    private readonly api: ApiClient,
    private readonly cipher: EnvelopeCipher,
    private readonly options: FileTransferOptions,
  ) {}

  async run(limits: { maxDownloadBytes?: number } = {}): Promise<TransferOutcome> {
    const maxBytes = limits.maxDownloadBytes ?? AUTO_DOWNLOAD_BYTES
    const plan = await this.core.files.transferPlan()
    const outcome: TransferOutcome = { sent: 0, received: 0, outOfSpace: 0, unavailable: 0 }

    const wanted = plan.download.filter((file) => file.size <= maxBytes && !damaged.has(file.id))
    const available = await this.stored(wanted.map((file) => file.id))
    const incoming = wanted.filter((file) => available.has(file.id))
    outcome.unavailable = wanted.length - incoming.length

    const outgoing = this.options.canWrite ? plan.upload : []
    let toSend = outgoing.length
    let toReceive = incoming.length
    const report = () => this.options.onProgress?.({ toSend, toReceive })
    report()

    if (this.options.canWrite) await this.remove(plan.remove)

    for (const file of outgoing) {
      if (this.options.cancelled?.()) return outcome
      try {
        await this.send(file)
        outcome.sent += 1
        toSend -= 1
      } catch (error) {
        if (!(error instanceof AppError && error.code === 'storage_limit_reached')) throw error
        // A smaller one may still fit, and receiving costs no room at all.
        outcome.outOfSpace += 1
      }
      report()
    }

    for (const file of incoming) {
      if (this.options.cancelled?.()) return outcome
      try {
        await this.receive(file)
        outcome.received += 1
      } catch (error) {
        const { code } = toAppError(error)
        // One bad file must not stand between a person and all the others.
        if (code !== 'decryption_failed' && code !== 'not_found') throw error
        if (code === 'decryption_failed') damaged.add(file.id)
        outcome.unavailable += 1
      }
      toReceive -= 1
      report()
    }

    return outcome
  }

  /** One file, now, whatever its size. False when no device has sent it yet. */
  async fetch(fileId: string): Promise<boolean> {
    const file = await this.core.files.getById(fileId)
    if (!file) return false
    try {
      await this.receive(file)
      return true
    } catch (error) {
      if (error instanceof AppError && error.code === 'not_found') return false
      throw error
    }
  }

  private async send(file: FileMeta): Promise<void> {
    const original = await this.core.files.getOriginal(file.id)
    const ciphertext = await this.cipher.seal(new Uint8Array(await original.arrayBuffer()) as Bytes)

    const { uploadId, upload } = await this.request<{
      uploadId: string | null
      upload: { url: string; headers: Record<string, string> } | null
    }>(`/sync/files/${file.id}/upload`, {
      method: 'POST',
      body: {
        deviceId: this.core.context.deviceId,
        sizeBytes: ciphertext.byteLength,
        checksum: await sha256Hex(ciphertext),
      },
    })

    // Null means another device, or this one before a restore, already did it.
    if (upload) {
      // The browser sets the length itself and refuses to have it assigned.
      const { 'content-length': _length, ...headers } = upload.headers
      await transfer(upload.url, {
        method: 'PUT',
        headers,
        body: ciphertext as unknown as BodyInit,
      })
      await this.request(`/sync/files/uploads/${uploadId}/complete`, { method: 'POST' })
    }
    await this.core.files.markTransfer([file.id], 'stored')
  }

  private async receive(file: FileMeta): Promise<void> {
    const { url } = await this.request<{ url: string }>(`/sync/files/${file.id}/download`)
    const response = await transfer(url)
    const bytes = await this.cipher.open(new Uint8Array(await response.arrayBuffer()) as Bytes)

    // The digest came inside the encrypted record. Whoever holds the storage can
    // hand over a different object, but not one that passes this.
    if ((await sha256Hex(bytes)) !== file.hash) {
      throw new AppError('decryption_failed', {
        message: 'This file arrived damaged and was not saved.',
      })
    }

    const original = new Blob([bytes as unknown as BlobPart], { type: file.mimeType })
    await this.core.files.saveDownloaded(file.id, original, await createThumbnail(original))
    this.options.onArrived?.(file.id)
  }

  private async stored(ids: string[]): Promise<Set<string>> {
    const stored = new Set<string>()
    for (const fileIds of batches(ids)) {
      const page = await this.request<{ stored: string[] }>('/sync/files/status', {
        method: 'POST',
        body: { fileIds },
      })
      for (const id of page.stored) stored.add(id)
    }
    return stored
  }

  private async remove(ids: string[]): Promise<void> {
    for (const fileIds of batches(ids)) {
      await this.request('/sync/files/delete', { method: 'POST', body: { fileIds } })
      await this.core.files.markTransfer(fileIds, 'removed')
    }
  }

  private request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return this.api.request<T>(path, { ...options, workspaceId: this.options.workspaceId })
  }
}

function batches(ids: string[]): string[][] {
  const result: string[][] = []
  for (let start = 0; start < ids.length; start += ID_BATCH) {
    result.push(ids.slice(start, start + ID_BATCH))
  }
  return result
}

/** Straight to and from storage, never through the API. */
async function transfer(url: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (cause) {
    throw new AppError('network_unavailable', {
      message: 'The connection was lost while a file was being transferred.',
      cause,
    })
  }
  if (!response.ok) {
    throw new AppError('internal', {
      message: 'A file could not be transferred. Clinote will try again.',
      details: { status: response.status },
    })
  }
  return response
}
