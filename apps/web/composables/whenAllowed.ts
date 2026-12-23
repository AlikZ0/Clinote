/**
 * Runs `load` once the reader is entitled to a feature, and again if they
 * become entitled later.
 *
 * Reading the entitlement once on mount is a trap. A page mounts before the
 * session is restored, so on a reload the answer is always "no", and a paying
 * clinic was told that nothing was scheduled today.
 */
import type { FeatureFlag } from '@clinote/types'

export function whenAllowed(feature: FeatureFlag, load: () => unknown): void {
  const { canUse } = useFeatureAccess()
  onMounted(() => {
    watch(
      () => canUse(feature),
      (allowed) => {
        if (allowed) void load()
      },
      { immediate: true },
    )
  })
}
