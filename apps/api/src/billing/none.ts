/**
 * No payment processor.
 *
 * Production refuses the stand-in provider, and no real one exists yet, so
 * without this the API could not be deployed at all. Everything that does not
 * involve money works; the two things that do say so.
 */
import { AppError } from '@clinote/shared'
import type { BillingProvider } from './provider'

function unavailable(): AppError {
  return new AppError('feature_not_available', {
    message: 'Payments are not available on this server yet.',
  })
}

export function createDisabledBillingProvider(): BillingProvider {
  return {
    name: 'none',
    async createCheckout() {
      throw unavailable()
    },
    async cancelSubscription() {
      throw unavailable()
    },
    async restoreSubscription() {
      return null
    },
    async handleWebhook() {
      // Nothing can sign a webhook here, so nothing may change a plan.
      throw new AppError('forbidden', { message: 'Invalid webhook signature.' })
    },
  }
}
