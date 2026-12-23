/**
 * Object storage for the demo: real URLs a browser can upload to, with the
 * bytes kept in this process.
 *
 * The device sends backups to storage directly, so the in-memory store that
 * tests use, whose URLs lead nowhere, would leave Cloud Backup broken on stage.
 */
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createMemoryObjectStore } from '../storage/objects/memory'
import type { ObjectStore } from '../storage/objects/ports'

const TTL_MS = 15 * 60_000

interface Grant {
  key: string
  method: 'PUT' | 'GET'
  sizeBytes: number
  expiresAt: number
}

export interface DemoObjectStore extends ObjectStore {
  handle(request: IncomingMessage, response: ServerResponse): Promise<void>
}

export function createDemoObjectStore(baseUrl: string): DemoObjectStore {
  const memory = createMemoryObjectStore()
  const bodies = new Map<string, Buffer>()
  const grants = new Map<string, Grant>()

  function grant(key: string, method: Grant['method'], sizeBytes = 0) {
    const token = randomBytes(24).toString('base64url')
    const expiresAt = Date.now() + TTL_MS
    grants.set(token, { key, method, sizeBytes, expiresAt })
    return { url: `${baseUrl}/${token}`, expiresAt: new Date(expiresAt).toISOString() }
  }

  return {
    async createUploadUrl(key, { sizeBytes }) {
      return {
        ...grant(key, 'PUT', sizeBytes),
        headers: { 'content-type': 'application/octet-stream' },
      }
    },
    async createDownloadUrl(key) {
      return grant(key, 'GET')
    },
    head: (key) => memory.head(key),
    checksum: (key) => memory.checksum(key),
    async delete(key) {
      bodies.delete(key)
      await memory.delete(key)
    },

    async handle(request, response) {
      const token = (request.url ?? '').split('?')[0]?.split('/').pop() ?? ''
      const allowed = grants.get(token)
      if (!allowed || allowed.method !== request.method || allowed.expiresAt < Date.now()) {
        response.writeHead(403).end()
        return
      }

      if (allowed.method === 'GET') {
        const body = bodies.get(allowed.key)
        if (!body) response.writeHead(404).end()
        else response.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
        return
      }

      const chunks: Buffer[] = []
      let received = 0
      for await (const chunk of request as AsyncIterable<Buffer>) {
        received += chunk.length
        // As with a presigned URL, the size was part of what was allowed.
        if (received > allowed.sizeBytes) {
          response.writeHead(403).end()
          return
        }
        chunks.push(chunk)
      }
      const body = Buffer.concat(chunks)
      bodies.set(allowed.key, body)
      memory.put(allowed.key, body)
      response.writeHead(200).end()
    },
  }
}
