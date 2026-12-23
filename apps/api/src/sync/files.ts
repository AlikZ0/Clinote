/**
 * The contents of synced files (docs/sync.md §6, docs/api.md §5).
 *
 * The same shape as a cloud backup: the device encrypts, asks for permission to
 * upload one object, sends it straight to storage, and the server verifies what
 * landed. It never learns a file's name, type or original digest.
 */
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { AppError } from '@clinote/shared'
import { z } from 'zod'
import { resolveEntitlement } from '../entitlements'
import type { Env } from '../env'
import { createRequireAuth, requireAuthContext } from '../plugins/authenticate'
import type { FileObjectRecord, Stores, SyncScope } from '../storage'
import type { ObjectStore } from '../storage/objects'
import { resolveSyncScope, requireWriteScope } from '../workspaces/access'
import { requireOwnedDevice, requirePersonalSync, workspaceOf } from './guards'

/** What the app accepts, 64 MB, and room for the envelope around it. */
export const MAX_FILE_OBJECT_BYTES = 65 * 1024 * 1024
export const MAX_FILE_IDS = 500

const checksumSchema = z.string().regex(/^[0-9a-f]{64}$/)
const uploadSchema = z.object({
  deviceId: z.uuid(),
  sizeBytes: z.number().int().positive().max(MAX_FILE_OBJECT_BYTES),
  checksum: checksumSchema,
})
const idsSchema = z.object({ fileIds: z.array(z.uuid()).min(1).max(MAX_FILE_IDS) })
const paramsSchema = z.object({ id: z.uuid() })

export async function registerFileRoutes(
  app: FastifyInstance,
  options: { env: Env; stores: Stores; objects: ObjectStore },
): Promise<void> {
  const requireAuth = createRequireAuth(options.env.JWT_SECRET)
  const { stores, objects } = options

  /** Whose plan the bytes are counted against: the workspace's owner, or oneself. */
  async function payerOf(scope: SyncScope): Promise<string> {
    if (!scope.workspaceId) return scope.userId
    const workspace = await stores.workspaces.findById(scope.workspaceId)
    if (!workspace) throw new AppError('not_found', { message: 'Workspace not found.' })
    return workspace.ownerUserId
  }

  async function discard(record: FileObjectRecord): Promise<void> {
    await objects.delete(record.objectKey).catch(() => undefined)
    await stores.files.delete(record.id)
  }

  /** Which of these files another device can already download. */
  app.post('/api/v1/sync/files/status', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const { fileIds } = idsSchema.parse(request.body)
    await requirePersonalSync(stores, userId, workspaceOf(request))
    const scope = await resolveSyncScope(stores, userId, workspaceOf(request))
    return { stored: await stores.files.listStored(scope, fileIds) }
  })

  app.post(
    '/api/v1/sync/files/:id/upload',
    {
      preHandler: requireAuth,
      config: {
        rateLimit: { max: options.env.NODE_ENV === 'test' ? 10_000 : 120, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const { userId } = requireAuthContext(request)
      const { id: fileId } = paramsSchema.parse(request.params)
      const body = uploadSchema.parse(request.body)
      await requirePersonalSync(stores, userId, workspaceOf(request))
      await requireOwnedDevice(stores, userId, body.deviceId)
      const scope = await requireWriteScope(stores, userId, workspaceOf(request))

      // A file's contents never change under one id, so there is nothing to
      // replace, and nobody gets to replace them.
      if (await stores.files.findStored(scope, fileId)) return { uploadId: null, upload: null }

      const payer = await payerOf(scope)
      const limit = (await resolveEntitlement(stores, payer)).limits.storageBytes ?? 0
      const usage = await stores.storageUsage.recalculate(payer)
      if (usage.bytesUsed + body.sizeBytes > limit) {
        throw new AppError('storage_limit_reached', {
          message: 'There is no room left in the cloud for this file.',
          details: { limit, used: usage.bytesUsed, required: body.sizeBytes },
        })
      }

      const id = randomUUID()
      const objectKey = `files/${scope.workspaceId ?? scope.userId}/${id}`
      await stores.files.create({
        id,
        userId: scope.workspaceId ? null : scope.userId,
        workspaceId: scope.workspaceId,
        fileId,
        objectKey,
        sizeBytes: body.sizeBytes,
        checksum: body.checksum,
        createdAt: new Date().toISOString(),
        completedAt: null,
      })

      reply.status(201)
      return {
        uploadId: id,
        upload: await objects.createUploadUrl(objectKey, { sizeBytes: body.sizeBytes }),
      }
    },
  )

  app.post(
    '/api/v1/sync/files/uploads/:id/complete',
    { preHandler: requireAuth },
    async (request) => {
      const { userId } = requireAuthContext(request)
      const { id } = paramsSchema.parse(request.params)
      await requirePersonalSync(stores, userId, workspaceOf(request))
      const scope = await requireWriteScope(stores, userId, workspaceOf(request))

      const record = await stores.files.findById(id)
      const mine =
        record &&
        (scope.workspaceId
          ? record.workspaceId === scope.workspaceId
          : record.userId === scope.userId)
      if (!mine) throw new AppError('not_found', { message: 'That upload does not exist.' })
      if (record.completedAt) return { stored: true }

      const metadata = await objects.head(record.objectKey)
      const intact =
        metadata?.sizeBytes === record.sizeBytes &&
        (await objects.checksum(record.objectKey)) === record.checksum

      // Losing the race to another device is a success: the file is there.
      const kept = intact && (await stores.files.complete(id, new Date().toISOString()))
      if (!kept) await discard(record)
      await stores.storageUsage.recalculate(await payerOf(scope))

      if (!intact) {
        throw new AppError('validation_failed', {
          message: 'The file arrived incomplete and was not kept.',
        })
      }
      return { stored: true }
    },
  )

  app.get('/api/v1/sync/files/:id/download', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const { id: fileId } = paramsSchema.parse(request.params)
    await requirePersonalSync(stores, userId, workspaceOf(request))
    const scope = await resolveSyncScope(stores, userId, workspaceOf(request))

    const record = await stores.files.findStored(scope, fileId)
    if (!record) {
      throw new AppError('not_found', { message: 'This file has not been uploaded yet.' })
    }
    return { ...(await objects.createDownloadUrl(record.objectKey)), checksum: record.checksum }
  })

  /** Files that were deleted on a device. Repeating it is harmless. */
  app.post('/api/v1/sync/files/delete', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = requireAuthContext(request)
    const { fileIds } = idsSchema.parse(request.body)
    await requirePersonalSync(stores, userId, workspaceOf(request))
    const scope = await requireWriteScope(stores, userId, workspaceOf(request))

    const records = await stores.files.listForFiles(scope, fileIds)
    for (const record of records) await discard(record)
    if (records.length > 0) await stores.storageUsage.recalculate(await payerOf(scope))

    reply.status(204)
    return null
  })
}
