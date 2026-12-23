/**
 * Two devices, one account (docs/sync.md).
 *
 * The unit tests prove the sync engine merges correctly. What only a browser
 * can show is that a real second device, holding only the passphrase, ends up
 * with the same records — through the whole chain of key derivation, envelope
 * encryption, transport and merge.
 */
import { expect, test } from '@playwright/test'
import {
  addClient,
  goOffline,
  newAccount,
  register,
  setUpEncryption,
  signIn,
  syncNow,
  unlock,
  upgrade,
  waitForServiceWorker,
} from '../support/app'

const PASSPHRASE = 'a passphrase for two devices'

test('a record written on one device appears on another', async ({ browser }) => {
  const account = newAccount('sync')

  const first = await browser.newContext()
  const deviceA = await first.newPage()
  await register(deviceA, account)
  await upgrade(deviceA, 'Pro')
  await setUpEncryption(deviceA, PASSPHRASE)
  await addClient(deviceA, { firstName: 'Mariam', lastName: 'Sargsyan' })
  await syncNow(deviceA)

  // A different browser context is a different device: its own IndexedDB, its
  // own device id, no shared memory with the first.
  const second = await browser.newContext()
  const deviceB = await second.newPage()
  await signIn(deviceB, account)
  await unlock(deviceB, PASSPHRASE)
  await syncNow(deviceB)

  await deviceB.goto('/clients')
  await expect(deviceB.getByText('Sargsyan Mariam')).toBeVisible()

  await first.close()
  await second.close()
})

test('a device that cannot unlock still works on its own data', async ({ browser }) => {
  const account = newAccount('locked')

  const first = await browser.newContext()
  const deviceA = await first.newPage()
  await register(deviceA, account)
  await upgrade(deviceA, 'Pro')
  await setUpEncryption(deviceA, PASSPHRASE)

  const second = await browser.newContext()
  const deviceB = await second.newPage()
  await signIn(deviceB, account)

  // No passphrase entered here. "Locked" is a state, not an error: the device
  // says what is missing and everything local keeps working.
  await deviceB.goto('/settings')
  await expect(deviceB.getByText('Unlock this device to sync and back up')).toBeVisible()

  await addClient(deviceB, { firstName: 'Local', lastName: 'Only' })
  await deviceB.goto('/clients')
  await expect(deviceB.getByText('Only Local')).toBeVisible()

  await first.close()
  await second.close()
})

/** One red pixel, which is enough for a browser to decode and draw. */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
)

test('a picture added on one device opens on another, also offline', async ({ browser }) => {
  test.skip(!process.env.E2E_S3_ENDPOINT, 'file contents need object storage')
  const account = newAccount('files')

  const first = await browser.newContext()
  const deviceA = await first.newPage()
  await register(deviceA, account)
  await upgrade(deviceA, 'Pro')
  await setUpEncryption(deviceA, PASSPHRASE)
  await addClient(deviceA, { firstName: 'Mariam', lastName: 'Sargsyan' })
  await deviceA.locator('input[type=file]').first().setInputFiles({
    name: 'xray.png',
    mimeType: 'image/png',
    buffer: PIXEL,
  })
  await expect(deviceA.locator('a[href^="/files/"]')).toBeVisible()
  const uploaded = deviceA.waitForResponse((response) => response.url().endsWith('/complete'))
  await syncNow(deviceA)
  expect((await uploaded).status()).toBe(200)

  const second = await browser.newContext()
  const deviceB = await second.newPage()
  await signIn(deviceB, account)
  await unlock(deviceB, PASSPHRASE)
  await syncNow(deviceB)
  await deviceB.goto('/clients')
  await deviceB.getByText('Sargsyan Mariam').click()
  // The preview is made on this device, so seeing it means the bytes arrived.
  await expect(deviceB.locator('.thumb img')).toBeVisible()

  await waitForServiceWorker(deviceB)
  await goOffline(deviceB)
  await deviceB.locator('a[href^="/files/"]').click()
  await expect(deviceB.locator('.viewer img')).toBeVisible()

  await first.close()
  await second.close()
})
