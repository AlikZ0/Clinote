import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ERROR_CODES } from '@clinote/shared'
import { CODE_MESSAGES, ERROR_MESSAGES, translateError } from './errors'
import { LOCALES } from './index'

const ROOT = join(import.meta.dirname, '../../..')
const SOURCES = ['apps/api/src', 'apps/web', 'packages/backup/src', 'packages/crypto/src']
const SKIP = new Set(['node_modules', 'dist', 'public', 'test'])

/** Read by a payment processor or an operator, never by a person using the app. */
const NOT_FOR_PEOPLE = new Set([
  'Invalid webhook signature.',
  'Unknown billing provider.',
  'Webhook body is not JSON.',
  'Webhook body is not a billing event.',
])

function* sourceFiles(directory: string): Generator<string> {
  for (const entry of readdirSync(directory)) {
    if (entry.startsWith('.') || SKIP.has(entry)) continue
    const path = join(directory, entry)
    if (statSync(path).isDirectory()) yield* sourceFiles(path)
    else if (/\.(ts|vue)$/.test(entry) && !entry.endsWith('.test.ts')) yield path
  }
}

/** Every literal message given to an `AppError`. Templates fall back to a code. */
function raisedMessages(): string[] {
  const found = new Set<string>()
  const pattern = /AppError\(\s*'\w+',\s*\{\s*message:\s*(?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/g
  for (const source of SOURCES) {
    for (const file of sourceFiles(join(ROOT, source))) {
      for (const match of readFileSync(file, 'utf8').matchAll(pattern)) {
        found.add((match[1] ?? match[2] ?? '').replaceAll("\\'", "'"))
      }
    }
  }
  return [...found].filter((message) => !NOT_FOR_PEOPLE.has(message))
}

describe('error messages', () => {
  it('has a translation for every error the code raises', () => {
    const raised = raisedMessages()
    // Guards the scan itself: a pattern that matches nothing would always pass.
    expect(raised.length).toBeGreaterThan(80)
    expect(raised.filter((message) => !(message in ERROR_MESSAGES))).toEqual([])
  })

  it('has a sentence for every code in every language', () => {
    for (const code of ERROR_CODES) {
      for (const locale of LOCALES) expect(CODE_MESSAGES[code][locale].length).toBeGreaterThan(5)
    }
  })

  it('falls back to the code when the sentence is unknown', () => {
    expect(translateError('device_limit_reached', 'You can use Clinote on 3 devices.', 'ru')).toBe(
      CODE_MESSAGES.device_limit_reached.ru,
    )
    expect(translateError('not_found', 'Workspace not found.', 'en')).toBe('Workspace not found.')
  })

  it('never shows a bare code', () => {
    expect(translateError('storage_quota_exceeded', 'storage_quota_exceeded', 'en')).toBe(
      CODE_MESSAGES.storage_quota_exceeded.en,
    )
  })
})
