/**
 * Files: photos, x-rays and PDFs.
 *
 * Metadata and bytes live in different tables (docs/indexeddb.md §4) but are
 * written in one transaction, so a metadata row can never point at bytes that
 * are not there.
 */
import type { Table } from 'dexie'
import { sha256Hex } from '@clinote/crypto'
import { AppError, createId, nowIso } from '@clinote/shared'
import { fileMetaSchema, type EntityType, type FileMeta } from '@clinote/types'
import { assertStorageHeadroom } from '../db'
import { toFileRow, type FileRow } from '../schema'
import { RecordRepository, type Page, type PageOptions } from './base'

export interface AddFileInput {
  clientId: string
  workId?: string
  name: string
  /** The original bytes, untouched. An x-ray is never recompressed. */
  original: Blob
  /** Small preview generated on ingest; lists render this, never the original. */
  thumbnail?: Blob | null
}

/**
 * What this device knows about a file's bytes in the cloud (docs/sync.md §6).
 * Kept in `syncState` under a key per file; no entry means "never settled".
 */
export type TransferState = 'stored' | 'removed'

export interface TransferPlan {
  /** Bytes are here and, as far as this device knows, nowhere else. */
  upload: FileMeta[]
  /** Metadata arrived, bytes did not. Newest first. */
  download: FileMeta[]
  /** Deleted files whose bytes may still be in the cloud. */
  remove: string[]
}

const TRANSFER_KEY = 'file:'

const LIVE = (row: FileRow) => row.isDeleted === 0

export class FileRepository extends RecordRepository<FileMeta, FileRow> {
  protected readonly entityType: EntityType = 'file'

  protected get table(): Table<FileRow, string> {
    return this.db.files
  }

  protected parse(input: unknown): FileMeta {
    return fileMetaSchema.parse(input)
  }

  protected toRow(domain: FileMeta): FileRow {
    return toFileRow(domain)
  }

  protected override extraWriteTables(): Table<unknown, unknown>[] {
    return [this.db.fileBlobs as unknown as Table<unknown, unknown>]
  }

  /**
   * Stores a file and returns its metadata.
   *
   * Content-addressed: re-adding identical bytes for the same client returns the
   * existing record, which is what makes import and restore idempotent
   * (docs/backup.md §8).
   */
  async addFile(input: AddFileInput): Promise<FileMeta> {
    const buffer = await input.original.arrayBuffer()
    const hash = await sha256Hex(new Uint8Array(buffer))

    const existing = await this.findByHash(input.clientId, hash)
    if (existing) return existing

    // Reserve headroom for the thumbnail and IndexedDB overhead as well.
    await assertStorageHeadroom(input.original.size + (input.thumbnail?.size ?? 0) + 64 * 1024)

    const timestamp = this.context.now()
    const domain = this.parse({
      id: createId(),
      clientId: input.clientId,
      workId: input.workId,
      name: input.name,
      mimeType: input.original.type || 'application/octet-stream',
      size: input.original.size,
      hash,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
      hlc: this.context.clock.tick(),
    })

    return this.write(domain, 'put', async () => {
      await this.db.fileBlobs.put({
        id: domain.id,
        original: input.original,
        thumbnail: input.thumbnail ?? null,
      })
    })
  }

  async findByHash(clientId: string, hash: string): Promise<FileMeta | null> {
    const rows = await this.run(() =>
      this.db.files.where('hash').equals(hash).filter(LIVE).toArray(),
    )
    const match = rows.find((row) => row.clientId === clientId)
    return match ? this.fromRow(match) : null
  }

  /** Original bytes, loaded only when someone actually opens the file. */
  async getOriginal(id: string): Promise<Blob> {
    const row = await this.run(() => this.db.fileBlobs.get(id))
    if (!row) {
      throw new AppError('not_found', {
        message: 'This file is not stored on this device.',
        details: { entityType: 'file' },
      })
    }
    return row.original
  }

  async getThumbnail(id: string): Promise<Blob | null> {
    const row = await this.run(() => this.db.fileBlobs.get(id))
    return row?.thumbnail ?? null
  }

  async listByClient(
    clientId: string,
    options: PageOptions<FileRow> = {},
  ): Promise<Page<FileMeta>> {
    return this.page('[clientId+createdKey]', clientId, (row) => row.createdKey, {
      reverse: true,
      filter: LIVE,
      ...options,
    })
  }

  async listByWork(workId: string): Promise<FileMeta[]> {
    const rows = await this.run(() =>
      this.db.files.where('workId').equals(workId).filter(LIVE).toArray(),
    )
    return rows.map((row) => this.fromRow(row))
  }

  /** Bytes held by live files on this device, for the storage indicator. */
  async totalBytes(): Promise<number> {
    let total = 0
    await this.run(() =>
      this.db.files
        .where('isDeleted')
        .equals(0)
        .each((row) => {
          total += row.size
        }),
    )
    return total
  }

  async hasBytes(id: string): Promise<boolean> {
    return (await this.run(() => this.db.fileBlobs.where('id').equals(id).count())) > 0
  }

  /** What is left to do so that every device can open every file. */
  async transferPlan(): Promise<TransferPlan> {
    return this.run(async () => {
      const [rows, local, states] = await Promise.all([
        this.db.files.toArray(),
        // Keys only: reading the rows would pull every x-ray into memory.
        this.db.fileBlobs.toCollection().primaryKeys(),
        this.db.syncState.where('key').startsWith(TRANSFER_KEY).toArray(),
      ])
      const here = new Set(local)
      const known = new Map(
        states.map((row) => [row.key.slice(TRANSFER_KEY.length), row.value as TransferState]),
      )

      const plan: TransferPlan = { upload: [], download: [], remove: [] }
      for (const row of rows) {
        const state = known.get(row.id)
        if (row.isDeleted === 1) {
          if (state !== 'removed') plan.remove.push(row.id)
        } else if (!here.has(row.id)) plan.download.push(this.fromRow(row))
        else if (state !== 'stored') plan.upload.push(this.fromRow(row))
      }
      plan.download.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      return plan
    })
  }

  async markTransfer(ids: readonly string[], state: TransferState): Promise<void> {
    const updatedAt = nowIso()
    await this.run(() =>
      this.db.syncState.bulkPut(
        ids.map((id) => ({ key: `${TRANSFER_KEY}${id}`, value: state, updatedAt })),
      ),
    )
  }

  /**
   * Stores bytes that came from another device. Not a change to the record, so
   * nothing is stamped or queued. Ignored if the file was deleted meanwhile.
   */
  async saveDownloaded(id: string, original: Blob, thumbnail: Blob | null): Promise<void> {
    await assertStorageHeadroom(original.size + (thumbnail?.size ?? 0) + 64 * 1024)
    await this.run(() =>
      this.db.transaction('rw', [this.db.files, this.db.fileBlobs, this.db.syncState], async () => {
        const row = await this.db.files.get(id)
        if (!row || row.isDeleted === 1) return
        await this.db.fileBlobs.put({ id, original, thumbnail })
        await this.markTransfer([id], 'stored')
      }),
    )
  }

  /**
   * Hard-deletes tombstoned files and their bytes.
   *
   * Deliberately separate from `softDelete`: keeping the bytes until a purge
   * makes undo possible and lets a tombstone that arrives from another device
   * be reversed (docs/indexeddb.md §4).
   */
  async purgeDeletedBefore(cutoffIso: string): Promise<number> {
    const stale = await this.run(() =>
      this.db.files
        .where('isDeleted')
        .equals(1)
        .filter((row) => (row.deletedAt ?? '') < cutoffIso)
        .primaryKeys(),
    )
    if (stale.length === 0) return 0

    await this.run(() =>
      this.db.transaction('rw', [this.db.files, this.db.fileBlobs], async () => {
        await this.db.fileBlobs.bulkDelete(stale)
        await this.db.files.bulkDelete(stale)
      }),
    )
    return stale.length
  }

  private fromRow(row: FileRow): FileMeta {
    const { isDeleted: _isDeleted, createdKey: _createdKey, ...file } = row
    return file
  }
}
