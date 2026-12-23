import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { LocalCore } from '~/database'
import { LOCALES } from '~/i18n'
import { createTestCore } from '../test/factories'
import { AppointmentService } from './appointmentService'
import { ClientService } from './clientService'
import { loadDemoData, type DemoServices } from './demoData'
import { FileService } from './fileService'
import { WorkService } from './workService'

let core: LocalCore
let services: DemoServices

beforeEach(async () => {
  core = await createTestCore()
  services = {
    clients: new ClientService(core),
    works: new WorkService(core),
    files: new FileService(core),
    appointments: new AppointmentService(core),
  }
})

afterEach(() => {
  core.close()
})

const paint = async () => new File(['picture'], 'demo.png', { type: 'image/png' })

describe('demo data', () => {
  it.each(LOCALES)('fills an empty device in %s', async (locale) => {
    await loadDemoData(services, locale, { paint })

    expect(await services.clients.count()).toBe(10)
    expect((await services.works.listRecent({ limit: 50 })).items).toHaveLength(9)
    expect(await core.files.count()).toBeGreaterThan(0)
  })

  it('has something to show today, at any hour', async () => {
    for (const hour of [0, 12, 23]) {
      const fresh = await createTestCore()
      const local = {
        clients: new ClientService(fresh),
        works: new WorkService(fresh),
        files: new FileService(fresh),
        appointments: new AppointmentService(fresh),
      }
      const now = new Date(2026, 8, 15, hour, 30)
      await loadDemoData(local, 'en', { now })

      const day = { start: new Date(2026, 8, 15), end: new Date(2026, 8, 16) }
      const today = await local.appointments.listRange(day)
      expect(today).toHaveLength(4)
      // One visit was left without an outcome, to show that the app asks.
      expect(await local.appointments.needingOutcome(now)).not.toHaveLength(0)
      fresh.close()
    }
  })

  it('is queued for sync like any other record', async () => {
    await loadDemoData(services, 'en')
    expect(await core.db.outbox.count()).toBeGreaterThanOrEqual(10)
  })

  it('refuses to mix with records that are already there', async () => {
    await services.clients.create({
      firstName: 'Real',
      lastName: 'Patient',
      arrivalDate: '2026-08-25',
    })
    await expect(loadDemoData(services, 'en')).rejects.toMatchObject({ code: 'validation_failed' })
    expect(await services.clients.count()).toBe(1)
  })
})
