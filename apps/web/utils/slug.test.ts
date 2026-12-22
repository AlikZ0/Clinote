import { describe, expect, it } from 'vitest'
import { createOrganizationRequestSchema } from '@clinote/types'
import { organizationSlug } from './slug'

describe('organizationSlug', () => {
  it.each([
    ['Main Clinic', 'main-clinic-1a2b3c4d'],
    ['  Café & Co. ', 'cafe-co-1a2b3c4d'],
    ['Главная клиника', 'org-1a2b3c4d'],
    ['Գլխավոր կլինիկա', 'org-1a2b3c4d'],
  ])('turns %s into %s', (name, expected) => {
    expect(organizationSlug(name, '1a2b3c4d-ffff')).toBe(expected)
  })

  it('is accepted by the API whatever the name', () => {
    for (const name of ['---', 'x'.repeat(255), '🦷', 'A']) {
      const slug = organizationSlug(name)
      expect(createOrganizationRequestSchema.safeParse({ name, slug }).success).toBe(true)
    }
  })
})
