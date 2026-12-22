/**
 * An organization's slug, made from its name.
 *
 * Always carries a random tail. Slugs are unique across every practice, and a
 * name in Armenian or Cyrillic leaves nothing of itself in `[a-z0-9-]`, so a
 * slug made from the name alone would be taken, or empty.
 */
export function organizationSlug(name: string, random: string = crypto.randomUUID()): string {
  const readable = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '')
  return `${readable || 'org'}-${random.slice(0, 8)}`
}
