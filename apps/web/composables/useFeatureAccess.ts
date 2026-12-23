/**
 * Single entry point for "can this user do this?" (product spec §45).
 *
 * Components ask for a feature, never for a plan id. The entitlement comes from
 * the server once accounts exist (Phase 7); until then it is the anonymous Free
 * snapshot, which is also the correct fail-closed default for a logged-out or
 * offline client.
 */
import {
  ANONYMOUS_ENTITLEMENT,
  DEFAULT_PLANS,
  FeatureAccessService,
  findPlan,
} from '@clinote/config'
import type { Entitlement, FeatureFlag, LimitKey } from '@clinote/types'
import { getLocalCore, withPersonalCore } from '~/database'

/**
 * Development affordance: lets a plan be simulated on this device so paid
 * screens can be built and reviewed before billing exists.
 *
 * It is deliberately visible in the UI and deliberately powerless: it only
 * applies while no server entitlement has been received, and every paid route
 * is re-checked server-side (docs/subscriptions.md §1). It can grant a screen,
 * never a capability.
 */
const PREVIEW_PLAN_SETTING = 'dev.previewPlan'

/** The last answer the server gave, for when it cannot be asked. */
const REMEMBERED_SETTING = 'entitlement.remembered'

/** Long enough for a holiday without network, short enough to mean something. */
const REMEMBER_MS = 30 * 86_400_000

interface RememberedEntitlement {
  entitlement: Entitlement
  at: number
}

/**
 * Features about the records themselves. Inside a workspace the owner's plan
 * pays for these (docs/subscriptions.md §8). The rest, such as backups, stay
 * with the member's own account.
 */
const WORKSPACE_PAID: ReadonlySet<FeatureFlag> = new Set(['calendar', 'appointments'])

export function useFeatureAccess() {
  const entitlement = useState<Entitlement>('entitlement', () => ANONYMOUS_ENTITLEMENT)
  const previewPlanId = useState<string | null>('entitlement.preview', () => null)
  /** Set once a real entitlement arrives from the API; the preview then stops applying. */
  const fromServer = useState('entitlement.fromServer', () => false)

  /** What the open workspace is entitled to; empty for the personal dataset. */
  const workspaceFeatures = useState<Entitlement['features']>('entitlement.workspace', () => ({}))

  const service = computed(() => new FeatureAccessService(entitlement.value))

  async function loadPreviewPlan(): Promise<void> {
    if (fromServer.value) return
    try {
      const core = await getLocalCore()
      const planId = await core.settings.get<string | null>(PREVIEW_PLAN_SETTING, null)
      applyPreview(planId)
    } catch {
      // No database yet: Free is the right answer.
    }
  }

  async function setPreviewPlan(planId: string | null): Promise<void> {
    applyPreview(planId)
    try {
      const core = await getLocalCore()
      if (planId) await core.settings.set(PREVIEW_PLAN_SETTING, planId)
      else await core.settings.remove(PREVIEW_PLAN_SETTING)
    } catch {
      // The preview is a convenience; failing to persist it is not an error.
    }
  }

  function applyPreview(planId: string | null): void {
    previewPlanId.value = planId
    const plan = planId ? findPlan(DEFAULT_PLANS, planId) : undefined
    entitlement.value = plan
      ? {
          planId: plan.id,
          status: 'active',
          features: plan.features,
          limits: plan.limits,
          usage: { storageBytes: 0, devices: 0, members: 0 },
          expiresAt: null,
        }
      : ANONYMOUS_ENTITLEMENT
  }

  function setEntitlement(next: Entitlement): void {
    fromServer.value = true
    previewPlanId.value = null
    entitlement.value = next
    void remember({ entitlement: next, at: Date.now() })
  }

  async function remember(value: RememberedEntitlement | null): Promise<void> {
    try {
      // A plain copy: IndexedDB cannot store a reactive proxy.
      const plain = JSON.parse(JSON.stringify(value)) as RememberedEntitlement
      await withPersonalCore((core) => core.settings.set(REMEMBERED_SETTING, plain))
    } catch {
      // Only costs the paid screens the next time there is no network.
    }
  }

  /** The server answered, and the session is over: no longer offline grace. */
  const forgetEntitlement = (): Promise<void> => remember(null)

  /**
   * Opens the paid screens with no server to ask. They read what is already on
   * this device, so refusing them offline would lock people out of their own
   * calendar. Grants no capability: every paid route checks for itself.
   */
  async function recallEntitlement(): Promise<void> {
    if (fromServer.value) return
    try {
      const stored = await withPersonalCore((core) =>
        core.settings.get<RememberedEntitlement | null>(REMEMBERED_SETTING, null),
      )
      if (!stored || Date.now() - stored.at > REMEMBER_MS) return
      const { expiresAt } = stored.entitlement
      if (expiresAt && Date.parse(expiresAt) < Date.now()) return
      entitlement.value = stored.entitlement
    } catch {
      // Free is the right answer.
    }
  }

  return {
    entitlement,
    previewPlanId,
    isPreview: computed(() => previewPlanId.value !== null && !fromServer.value),
    planId: computed(() => entitlement.value.planId),
    canUse: (feature: FeatureFlag) =>
      service.value.canUse(feature) ||
      (WORKSPACE_PAID.has(feature) && workspaceFeatures.value[feature] === true),
    workspaceFeatures,
    recallEntitlement,
    forgetEntitlement,
    limit: (key: LimitKey) => service.value.limit(key),
    loadPreviewPlan,
    setPreviewPlan,
    setEntitlement,
  }
}
