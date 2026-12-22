import { describe, expect, it } from 'vitest'
import { createBillingProvider } from './billing'
import { loadEnv } from './env'

const load = (extra: Record<string, string>) => loadEnv(extra as NodeJS.ProcessEnv)

const production = {
  NODE_ENV: 'production',
  JWT_SECRET: 'a'.repeat(48),
  BILLING_PROVIDER: 'none',
}

describe('flags left unset', () => {
  it('sends the refresh cookie as Secure in production', () => {
    expect(load(production).COOKIE_SECURE).toBe(true)
    expect(load({ ...production, COOKIE_SECURE: 'false' }).COOKIE_SECURE).toBe(false)
    expect(load({ NODE_ENV: 'development' }).COOKIE_SECURE).toBe(false)
  })

  it('applies migrations on boot everywhere but production', () => {
    expect(load(production).DATABASE_MIGRATE_ON_BOOT).toBe(false)
    expect(load({ NODE_ENV: 'development' }).DATABASE_MIGRATE_ON_BOOT).toBe(true)
  })
})

describe('a production deployment without a payment processor', () => {
  it('starts, sells nothing, and accepts no webhook', async () => {
    const provider = createBillingProvider(load(production))
    await expect(provider.createCheckout({} as never)).rejects.toMatchObject({
      code: 'feature_not_available',
    })
    await expect(provider.handleWebhook('{}', 'anything')).rejects.toMatchObject({
      code: 'forbidden',
    })
  })
})
