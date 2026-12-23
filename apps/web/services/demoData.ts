/**
 * An invented dental clinic, for showing Clinote to somebody.
 *
 * It is written on the device, through the same services as real work: the
 * server cannot be asked to prepare it, because the server cannot write records
 * it is unable to read. Offered only by a build made with `NUXT_PUBLIC_DEMO`
 * (docs/demo.md), and only into an empty dataset, so that fiction never ends up
 * among real patients.
 */
import { AppError } from '@clinote/shared'
import type { AppointmentStatus } from '@clinote/types'
import type { Locale } from '~/i18n'
import { addDays, addMinutes, dayKey, startOfDay } from '~/utils/calendar'
import type { AppointmentService } from './appointmentService'
import type { ClientService } from './clientService'
import type { FileService } from './fileService'
import type { WorkService } from './workService'
import { DEMO_TEXT, type VisitKind } from './demoText'

export interface DemoServices {
  clients: ClientService
  works: WorkService
  files: FileService
  appointments: AppointmentService
}

export type DemoImage = 'xray' | 'before' | 'after'

/** Drawn rather than bundled: no real patient's picture, and nothing to download. */
export type DemoImagePainter = (kind: DemoImage) => Promise<File | null>

interface PlannedVisit {
  /** Days from today; negative is in the past. */
  day: number
  time: [hours: number, minutes: number]
  minutes: number
  client: number
  kind: VisitKind
  /** What happened. A past visit without one is left for the calendar to ask about. */
  outcome?: AppointmentStatus
}

const VISITS: PlannedVisit[] = [
  { day: -6, time: [10, 0], minutes: 60, client: 0, kind: 'implant', outcome: 'completed' },
  { day: -5, time: [12, 30], minutes: 30, client: 3, kind: 'checkup', outcome: 'completed' },
  { day: -4, time: [15, 0], minutes: 45, client: 5, kind: 'filling', outcome: 'no_show' },
  { day: -3, time: [11, 0], minutes: 60, client: 1, kind: 'crown', outcome: 'completed' },
  { day: -2, time: [16, 0], minutes: 30, client: 7, kind: 'consultation', outcome: 'cancelled' },
  { day: -1, time: [9, 30], minutes: 45, client: 2, kind: 'cleaning', outcome: 'completed' },
  { day: -1, time: [14, 0], minutes: 30, client: 6, kind: 'checkup' },
  { day: 0, time: [9, 0], minutes: 45, client: 4, kind: 'filling' },
  { day: 0, time: [11, 30], minutes: 60, client: 0, kind: 'crown' },
  { day: 0, time: [15, 0], minutes: 30, client: 8, kind: 'consultation' },
  { day: 0, time: [17, 30], minutes: 45, client: 9, kind: 'cleaning' },
  { day: 1, time: [10, 0], minutes: 60, client: 1, kind: 'crown' },
  { day: 1, time: [13, 0], minutes: 30, client: 5, kind: 'filling' },
  { day: 2, time: [12, 0], minutes: 45, client: 3, kind: 'whitening' },
  { day: 3, time: [9, 30], minutes: 90, client: 7, kind: 'implant' },
  { day: 5, time: [16, 30], minutes: 30, client: 2, kind: 'checkup' },
  { day: 8, time: [11, 0], minutes: 45, client: 6, kind: 'cleaning' },
]

/** One day before and two hours before, as most clinics would choose. */
const REMINDERS = [24 * 60, 2 * 60]

export async function loadDemoData(
  services: DemoServices,
  locale: Locale,
  options: { now?: Date; paint?: DemoImagePainter } = {},
): Promise<void> {
  if ((await services.clients.count()) > 0) {
    throw new AppError('validation_failed', {
      message: 'Demo data can only be loaded into an empty dataset.',
    })
  }

  const now = options.now ?? new Date()
  const text = DEMO_TEXT[locale]
  const clientIds: string[] = []

  for (const [index, person] of text.people.entries()) {
    const client = await services.clients.create({
      firstName: person.firstName,
      lastName: person.lastName,
      arrivalDate: dayKey(addDays(now, -(400 - index * 37))),
      // 555 numbers and `.example` addresses reach nobody.
      phone: `+374 55 5550${String(index + 10)}`,
      email: `patient${index + 1}@clinic.example`,
      ...(person.notes ? { notes: person.notes } : {}),
    })
    clientIds.push(client.id)

    for (const [position, work] of person.works.entries()) {
      const created = await services.works.create({
        clientId: client.id,
        date: dayKey(addDays(now, -(12 + index * 9 + position * 45))),
        title: work.title,
        description: work.description,
      })

      for (const kind of work.images ?? []) {
        const image = await options.paint?.(kind)
        if (image) await services.files.addFiles(client.id, [image], { workId: created.id })
      }
    }
  }

  for (const visit of VISITS) {
    const clientId = clientIds[visit.client]
    if (!clientId) continue

    const start = startOfDay(addDays(now, visit.day))
    start.setHours(...visit.time)
    const appointment = await services.appointments.create({
      clientId,
      startAt: start.toISOString(),
      durationMinutes: visit.minutes,
      title: text.visits[visit.kind],
      reminderOffsetsMinutes: REMINDERS,
    })

    // Whatever is already over today went to plan, at any hour the demo is given.
    const over = addMinutes(start, visit.minutes) <= now
    const outcome = visit.outcome ?? (visit.day === 0 && over ? 'completed' : undefined)
    if (outcome) await services.appointments.setStatus(appointment.id, outcome)
  }
}

/**
 * Empties this browser for the next showing: every Clinote database, the
 * personal one and those of shared workspaces alike.
 */
export async function clearDemoDevice(): Promise<void> {
  const databases = await indexedDB.databases()
  await Promise.all(
    databases.map(
      ({ name }) =>
        new Promise<void>((resolve) => {
          if (!name) return resolve()
          const request = indexedDB.deleteDatabase(name)
          // Blocked means another tab holds it open. The deletion still happens
          // once that tab lets go, and the reload that follows lets go of ours.
          request.onsuccess = request.onerror = request.onblocked = () => resolve()
        }),
    ),
  )
}
