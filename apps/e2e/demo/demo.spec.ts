/**
 * The demonstration, start to finish, in Russian, as docs/demo.md describes it.
 *
 * One long test on purpose. A demo is a single sitting, and what breaks it is a
 * step that only works when the one before it was done differently.
 */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../../packages/config/src/demo'
import { cardFor, switchWorkspace, waitForServiceWorker } from '../support/app'

const [OWNER, DOCTOR] = [DEMO_ACCOUNTS[0].email, DEMO_ACCOUNTS[1].email]

async function openDevice(browser: Browser, problems: string[]): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 500) problems.push(`${response.status()} ${response.url()}`)
  })
  return page
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/auth/login')
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(DEMO_PASSWORD)
  await page.locator('form button[type=submit]').click()
  await expect(page.getByText(email)).toBeVisible()
}

async function encrypt(page: Page, passphrase: string): Promise<void> {
  await page.goto('/settings')
  const card = cardFor(page, 'Шифрование')
  await card.locator('input[type=password]').nth(0).fill(passphrase)
  await card.locator('input[type=password]').nth(1).fill(passphrase)
  await card.getByRole('checkbox').check()
  await card.getByRole('button', { name: 'Включить шифрование' }).click()
  await card.getByRole('button', { name: 'Я записал' }).click()
  await expect(card.getByText('Устройство разблокировано')).toBeVisible()
}

async function sync(page: Page): Promise<void> {
  await page.goto('/settings')
  const card = cardFor(page, 'Облачная синхронизация')
  await expect(async () => {
    await card.getByRole('button', { name: 'Синхронизировать' }).click({ timeout: 2_000 })
    await expect(card.locator('dd.value').first()).toHaveText('0', { timeout: 4_000 })
  }).toPass({ timeout: 40_000 })
}

test('the demonstration works from the first screen to the last', async ({ browser }) => {
  const problems: string[] = []
  const owner = await openDevice(browser, problems)

  await test.step('the business plan and an encrypted cloud', async () => {
    await signIn(owner, OWNER)
    await encrypt(owner, 'наша клиника работает с девяти')
  })

  await test.step('a clinic of its own', async () => {
    await owner.goto('/team')
    const create = cardFor(owner, 'Создать пространство')
    await create.getByRole('textbox').fill('Клиника на Абовяна')
    await create.getByRole('button', { name: 'Создать пространство' }).click()
    await expect(owner.locator('.switcher__name')).toHaveText('Клиника на Абовяна')
  })

  await test.step('invented patients, in the language of the screen', async () => {
    await owner.goto('/')
    await owner.getByRole('button', { name: 'Загрузить демо-данные' }).click()
    await expect(owner.locator('.stat__value').first()).toHaveText('10')
    // The language was not lost with the switch to another dataset.
    await expect(owner.getByRole('heading', { name: 'Сегодня' })).toBeVisible()
    await expect(owner.getByText('Саргсян Мариам')).toBeVisible()
  })

  await test.step('a patient, with a picture', async () => {
    await owner.goto('/clients')
    await owner.getByText('Саргсян Мариам').click()
    await expect(owner.getByText('Имплант, зуб 36')).toBeVisible()
    await owner.locator('a[href^="/files/"]').first().click()
    await expect(owner.getByRole('heading', { name: 'xray.png' })).toBeVisible()
  })

  await test.step('the calendar', async () => {
    await owner.goto('/calendar')
    await expect(owner.getByText('Саргсян Мариам').first()).toBeVisible()
  })

  const doctor = await openDevice(browser, problems)

  await test.step('a doctor joins, and is given the key by the owner', async () => {
    await sync(owner)
    await owner.goto('/team')
    const invite = cardFor(owner, 'Пригласить')
    await invite.locator('input[type=email]').fill(DOCTOR)
    await invite.getByRole('combobox').selectOption('doctor')
    await invite.getByRole('button').click()
    const code = await invite.locator('code').innerText()

    await signIn(doctor, DOCTOR)
    await doctor.goto('/team')
    const join = cardFor(doctor, 'Присоединиться')
    await join.getByRole('textbox').fill(code)
    await join.getByRole('button', { name: 'Присоединиться' }).click()
    await expect(doctor.locator('.switcher')).toBeVisible()
    await encrypt(doctor, 'у врача другая парольная фраза')
    await switchWorkspace(doctor, 'Клиника на Абовяна')

    await owner.goto('/team')
    await owner.getByRole('button', { name: 'Выдать доступ' }).click()
    await expect(owner.getByRole('button', { name: 'Выдать доступ' })).toBeHidden()
  })

  await test.step('and sees the patients, the picture and the calendar', async () => {
    await doctor.reload()
    await sync(doctor)
    await doctor.goto('/clients')
    await expect(doctor.getByText('Саргсян Мариам')).toBeVisible()
    await doctor.getByText('Саргсян Мариам').click()
    await expect(doctor.locator('.thumb img').first()).toBeVisible()
    await doctor.locator('a[href^="/files/"]').first().click()
    await expect(doctor.locator('.viewer img')).toBeVisible()
    await doctor.goto('/calendar')
    await expect(doctor.getByText('Саргсян Мариам').first()).toBeVisible()
  })

  await test.step('all of it without network', async () => {
    await doctor.goto('/')
    await waitForServiceWorker(doctor)
    await doctor.context().setOffline(true)
    await doctor.goto('/calendar')
    await expect(doctor.getByText('Саргсян Мариам').first()).toBeVisible()
    await doctor.context().setOffline(false)
  })

  await test.step('a cloud backup', async () => {
    await switchWorkspace(owner, 'Личное')
    await owner.getByRole('button', { name: 'Загрузить демо-данные' }).click()
    await expect(owner.locator('.stat__value').first()).toHaveText('10')
    await owner.goto('/backup')
    const cloud = cardFor(owner, 'Облачная копия')
    await cloud.getByRole('button', { name: 'Сделать копию' }).click()
    await expect(cloud.getByRole('button', { name: 'Восстановить' })).toBeVisible()
  })

  await test.step('and back to the beginning for the next showing', async () => {
    await owner.goto('/')
    await owner.getByRole('button', { name: 'Начать демо заново' }).click()
    await owner.getByRole('button', { name: 'Да, стереть' }).click()
    await expect(owner.getByRole('button', { name: 'Загрузить демо-данные' })).toBeVisible()
    await expect(owner.locator('.stat__value').first()).toHaveText('0')
  })

  expect(problems).toEqual([])
})
