/**
 * The organization screen: who pays, and who manages that.
 *
 * Walked with two people, because the interesting part is what the second one
 * can and cannot do: a billing member sees the plan and the log, and nothing
 * that would let them bring anybody in.
 */
import { expect, test } from '@playwright/test'
import { cardFor, newAccount, register, upgrade } from '../support/app'

test('an owner invites a billing manager, who sees the plan but cannot invite', async ({
  browser,
}) => {
  const owner = newAccount('org-owner')
  const manager = newAccount('org-manager')

  const ownerPage = await (await browser.newContext()).newPage()
  await register(ownerPage, owner)
  await upgrade(ownerPage, 'Business')

  await ownerPage.goto('/settings')
  await ownerPage.getByRole('link', { name: 'Organization' }).click()
  const create = cardFor(ownerPage, 'Create an organization')
  await create.getByLabel('Organization name').fill('Глобус Dental')
  await create.getByRole('button', { name: 'Create organization' }).click()

  // Bought on the account, and it covers the organization.
  await expect(cardFor(ownerPage, 'Глобус Dental')).toContainText('Clinote Business')

  const inviteCard = cardFor(ownerPage, 'Invite a manager')
  await inviteCard.getByLabel('Email').fill(manager.email)
  await inviteCard.getByLabel('Role').selectOption({ label: 'Billing' })
  await inviteCard.getByRole('button', { name: 'Send invitation' }).click()
  const token = await inviteCard.locator('code').innerText()

  const managerPage = await (await browser.newContext()).newPage()
  await register(managerPage, manager)
  await managerPage.goto('/organization')
  const join = cardFor(managerPage, 'Join an organization')
  await join.getByLabel('Invitation code').fill(token)
  await join.getByRole('button', { name: 'Join', exact: true }).click()

  await expect(cardFor(managerPage, 'Глобус Dental')).toContainText('Clinote Business')
  await expect(cardFor(managerPage, 'Organization log')).toContainText('Joined the organization')
  await expect(cardFor(managerPage, 'Invite a manager')).toHaveCount(0)
  await expect(cardFor(managerPage, 'Organization settings')).toHaveCount(0)

  // Survives a reload, then the owner takes the role away again.
  await ownerPage.reload()
  const row = cardFor(ownerPage, 'Managers').locator('.list-item', { hasText: manager.email })
  await row.getByRole('button', { name: 'Remove' }).click()
  await row.getByRole('button', { name: 'Yes, I am sure' }).click()
  await expect(row).toHaveCount(0)
  await expect(cardFor(ownerPage, 'Organization log')).toContainText('Removed a manager')
})
