/** What the change stream and the files behind it both have to check. */
import { AppError } from '@clinote/shared'
import { resolveEntitlement } from '../entitlements'
import type { Stores } from '../storage'

/**
 * A workspace stream is addressed by a header rather than a path, because
 * "which dataset am I talking about" is ambient for every sync call, exactly
 * like "which device".
 */
export function workspaceOf(request: { headers: Record<string, unknown> }): string | null {
  const header = request.headers['x-clinote-workspace']
  return typeof header === 'string' && header.length > 0 ? header : null
}

/**
 * Cloud Sync is a paid capability, and the server is where that is decided.
 *
 * Only for a *personal* stream. A workspace stream is paid for by whoever owns
 * the workspace, which `resolveSyncScope` checks instead — an assistant on the
 * free plan still works in their clinic's records.
 */
export async function requirePersonalSync(
  stores: Stores,
  userId: string,
  workspaceId: string | null,
): Promise<void> {
  if (workspaceId) return
  const entitlement = await resolveEntitlement(stores, userId)
  if (entitlement.features.cloudSync !== true) {
    throw new AppError('feature_not_available', {
      message: 'Cloud Sync is available with Clinote Pro.',
    })
  }
}

/**
 * A device may only speak for itself. Without this, one stolen token could
 * forge envelopes attributed to another device and corrupt ordering.
 */
export async function requireOwnedDevice(
  stores: Stores,
  userId: string,
  deviceId: string,
): Promise<void> {
  const device = await stores.devices.findById(deviceId)
  if (!device || device.userId !== userId || device.revokedAt) {
    throw new AppError('forbidden', {
      message: 'This device is not registered on your account.',
    })
  }
}
