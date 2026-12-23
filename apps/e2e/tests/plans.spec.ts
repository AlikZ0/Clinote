/**
 * What a Free account sees (product spec §56, invariant I2).
 *
 * A locked feature has to explain itself. And nothing that is already on the
 * device may stop working because of a plan.
 */
import { expect, test, type Page } from '@playwright/test'
import {
  addClient,
  goOffline,
  goOnline,
  newAccount,
  register,
  upgrade,
  waitForServiceWorker,
} from '../support/app'

test('a locked feature explains itself instead of disappearing', async ({ page }) => {
  await page.goto('/calendar')

  await expect(page.getByText('Available with Clinote Pro')).toBeVisible()
  await expect(page.getByRole('link', { name: 'See plans' })).toBeVisible()
})

test('local data keeps working while a paid feature is locked', async ({ page }) => {
  await register(page, newAccount('free'))
  await addClient(page, { firstName: 'Mariam', lastName: 'Sargsyan' })

  await page.goto('/calendar')
  await expect(page.getByText('Available with Clinote Pro')).toBeVisible()

  // The point of I2: the lock is on the feature, never on the records.
  await page.goto('/clients')
  await expect(page.getByText('Sargsyan Mariam')).toBeVisible()
})

/** Books the first client that matches, today, through the real form. */
async function bookToday(page: Page, lastName: string): Promise<void> {
  await page.goto('/calendar/new')
  await page.getByRole('searchbox').fill(lastName)
  await page.locator('.picker__option').first().click()
  await page.getByRole('button', { name: 'Save appointment' }).click()
  await expect(page).not.toHaveURL(/calendar\/new/)
}

test('a paid calendar is there after a reload, and with no network', async ({ page }) => {
  await register(page, newAccount('pro'))
  await upgrade(page, 'Pro')
  await addClient(page, { firstName: 'Mariam', lastName: 'Sargsyan' })
  await bookToday(page, 'Sargsyan')

  // The session is restored after the page mounts. The dashboard used to look
  // before that, see nobody entitled, and report an empty day.
  await page.goto('/')
  await expect(page.locator('.card', { hasText: 'Today' }).getByText('Sargsyan')).toBeVisible()

  await waitForServiceWorker(page)
  await goOffline(page)
  await page.goto('/calendar')
  await expect(page.getByText('Sargsyan Mariam')).toBeVisible()
  await expect(page.getByText('Available with Clinote Pro')).toBeHidden()
  await goOnline(page)

  // Signing out takes it away, offline or not.
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.goto('/calendar')
  await expect(page.getByText('Available with Clinote Pro')).toBeVisible()
})

test('a session the server refused does not come back when the network goes', async ({ page }) => {
  await register(page, newAccount('refused'))
  await upgrade(page, 'Pro')
  await waitForServiceWorker(page)

  // Let the page finish restoring its session. A refresh still in flight answers
  // with a new cookie, which would undo the clearing below.
  const restored = page.waitForResponse((response) => response.url().endsWith('/users/me'))
  await page.goto('/calendar')
  await restored
  await expect(page.getByRole('link', { name: 'New appointment' })).toBeVisible()

  await page.context().clearCookies()
  const refused = page.waitForResponse((response) => response.url().includes('/auth/refresh'))
  await page.goto('/calendar')
  expect((await refused).status()).toBe(401)
  await expect(page.getByText('Available with Clinote Pro')).toBeVisible()

  await goOffline(page)
  await page.reload()
  await expect(page.getByText('Available with Clinote Pro')).toBeVisible()
  await goOnline(page)
})
