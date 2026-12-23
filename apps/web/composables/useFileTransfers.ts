/**
 * File contents on their way to and from other devices (docs/sync.md §6).
 */
import { AppError } from '@clinote/shared'
import { activeWorkspaceId, getLocalCore } from '~/database'
import { FileTransferService } from '~/services/fileTransferService'

/** Browsers that support it say when somebody asked to save mobile data. */
function savingData(): boolean {
  return Boolean(
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
  )
}

/** One run at a time, and a backup can wait for the one in progress. */
let current: Promise<void> | null = null

export function useFileTransfers() {
  const toSend = useState('files.toSend', () => 0)
  const toReceive = useState('files.toReceive', () => 0)
  const outOfSpace = useState('files.outOfSpace', () => 0)
  const running = useState('files.running', () => false)
  /** The last file to arrive, for a screen that is already showing its place. */
  const arrived = useState<string | null>('files.arrived', () => null)

  const sync = useSync()
  const workspace = useWorkspace()

  async function service(): Promise<FileTransferService | null> {
    const cipher = sync.ready() ? sync.activeCipher() : null
    if (!cipher) return null

    // Taken together: a cipher from one dataset and the database of another
    // would upload files their own clinic cannot open.
    const workspaceId = activeWorkspaceId()
    const canWrite = workspace.allows('clients.write')
    const core = await getLocalCore()
    if (activeWorkspaceId() !== workspaceId) return null

    return new FileTransferService(core, useApi(), cipher, {
      workspaceId,
      canWrite,
      cancelled: () => activeWorkspaceId() !== workspaceId,
      onProgress: (progress) => {
        toSend.value = progress.toSend
        toReceive.value = progress.toReceive
      },
      onArrived: (id) => {
        arrived.value = id
      },
    })
  }

  /** Sends and receives what is waiting. Never throws; the next sync retries. */
  async function run(options: { everything?: boolean } = {}): Promise<void> {
    if (current) {
      await current
      if (!options.everything) return
    }
    current ??= perform(options).finally(() => {
      current = null
    })
    await current
  }

  async function perform(options: { everything?: boolean }): Promise<void> {
    running.value = true
    try {
      const maxDownloadBytes = options.everything ? Infinity : savingData() ? 0 : undefined
      const outcome = await (await service())?.run({ maxDownloadBytes })
      if (outcome) outOfSpace.value = outcome.outOfSpace
    } catch {
      // The counts stay on the sync card, which is what there is to say.
    } finally {
      running.value = false
    }
  }

  /** False when there is nothing to fetch yet, or nobody to ask. */
  async function fetchNow(fileId: string): Promise<boolean> {
    try {
      return (await (await service())?.fetch(fileId)) ?? false
    } catch (error) {
      if (error instanceof AppError && error.code === 'network_unavailable') return false
      throw error
    }
  }

  return { toSend, toReceive, outOfSpace, running, arrived, run, fetchNow }
}
