# Clinote

Local-first practice management for small clinics: clients, works, files and
appointments live in IndexedDB on the user's device. A paid plan adds an
encrypted cloud (sync, backup, teams) that the server cannot read.

- **Free** — everything local, no account needed.
- **Pro** — cloud sync, cloud backup, calendar, reminders, several devices.
- **Business** — shared workspaces, roles, audit log, organizations.

The interface exists in English, Russian and Armenian. The person who owns this
project writes in Russian; code, comments and docs are in English.

## Commands

```bash
pnpm install
pnpm dev                     # web :3000, api :3001 (in-memory store by default)
pnpm demo                    # the whole product on localhost:4000, no Docker (docs/demo.md)
pnpm verify                  # typecheck + lint + test + build
pnpm format                  # CI fails on unformatted files, and verify does not check
pnpm exec vitest run --project web syncEngine    # one project, one file
pnpm --filter @clinote/e2e test                  # Playwright, against the built bundle
```

Vitest projects: `web`, `api:memory`, `api:postgres`, one per package. The
PostgreSQL project exists only when `TEST_DATABASE_URL` is set, so **a green
`pnpm test` without it says nothing about SQL**. Before touching
`storage/postgres` or a migration, run:

```bash
pnpm db:up     # or any PostgreSQL 16+; needs Docker
TEST_DATABASE_URL=postgres://clinote:clinote@127.0.0.1:5433/clinote pnpm test
```

That suite truncates its tables. In a container with a preinstalled browser, set
`E2E_CHROMIUM_PATH=/opt/pw-browsers/chromium` for the end-to-end tests.

## Map

```
apps/web        Nuxt 4 SPA/PWA (ssr: false)
  pages/ components/      rendering only
  composables/            reactive state, one per topic (useSync, useWorkspace, useOrganization…)
  services/               use cases: sync engine, import/export, encryption, reminders
  database/               Dexie schema, migrations, repositories, outbox
  service-worker/sw.ts    precache; renders push text from local data
  services/demoData.ts    invented clinic; offered only by the bundle `pnpm demo` builds
  build/csp.ts            hashes Nuxt's inline script into the CSP at build time
apps/api        Fastify 5
  src/app.ts              wiring, error → HTTP status mapping
  src/<area>/routes.ts    auth, devices, sync, backups, notifications, billing, workspaces, organizations
  src/entitlements.ts     the only place a subscription becomes permissions
  src/storage/ports.ts    persistence interfaces; adapters in memory.ts and postgres/
  src/db/migrations/      forward-only SQL
  src/demo/               the server behind `pnpm demo`; never deployed
  src/worker.ts           reminders, backup retention
apps/e2e        Playwright
packages/types   entities, DTOs, zod schemas — the wire format, used by both apps
packages/config  plan catalog defaults, FeatureAccessService
packages/crypto  Web Crypto envelopes, key hierarchy, sealing to a colleague
packages/backup  archive format, checksums, merge
packages/shared  ids, hybrid logical clock, AppError taxonomy
deploy/          Dockerfiles, nginx, production compose
docs/            specifications; start at docs/README.md
```

Frontend calls go one way: component → composable → service → repository →
Dexie. A component never imports Dexie.

## Rules that are easy to break

The full list with reasons is in `docs/architecture.md` §2.

- **The server never sees client data.** No names, notes, titles or files, in
  requests, logs, emails or audit entries. New fields on the wire are ciphertext
  or metadata such as sizes, counts and opaque ids.
- **The app works with no network and no account.** A failed request is a normal
  state, not an error screen. Local data stays readable after a plan lapses.
- **Every local write goes through a service**, so that the clock stamp and the
  outbox entry happen in the same transaction. Otherwise the change never syncs.
- **Gating is enforced by the API.** Frontend checks are only UX. Branch on
  features (`entitlement.features.teams`), never on a plan id.
- **Prices and limits are rows in `plans`**, not frontend constants.
- **Errors are `AppError` with a code from `ERROR_CODES`.** An unknown code
  becomes a 500.
- **A released migration is never edited.** Add the next number.
- **Both storage adapters change together**, and tests run against both.
- **Every string goes into `en.ts`, `ru.ts` and `hy.ts`.** A test compares keys
  and placeholders.
- **No second Content-Security-Policy** in a web server: the page carries its
  own, and two would block the app.

## Two kinds of "team"

They are separate on purpose, and mixing them up is a privacy bug.

|         | Workspace                                                | Organization                           |
| ------- | -------------------------------------------------------- | -------------------------------------- |
| Is      | a shared dataset with one key                            | who pays                               |
| Roles   | owner, admin, doctor, assistant, viewer                  | owner, admin, billing                  |
| Can see | records, once a colleague's device seals the key to them | plan, managers, workspace names, sizes |
| Screen  | `/team`                                                  | `/organization`                        |
| Log     | `audit_events`                                           | `organization_audit_events`            |

Workspace features are paid for by the plan of the workspace's **owner account**.
An organization uses its own subscription, or else its owner's, and the latter
covers only the first organization that person created.

## State of the project

Phases 0–15 of `docs/roadmap.md` are done, and 16–19 work with gaps listed there.
That file is the only status document to trust. The root files
`PHASE_*`, `SESSION_SUMMARY_*`, `NEXT_STEPS.md`, `ARCHITECTURE_INDEX.md` and
`QUICK_REFERENCE.md` are history: they describe a plan, partly for React, and
some of what they call finished was not.

What stands between this and paying customers:

1. **No payment processor.** `BILLING_PROVIDER` is `manual` (development, takes
   no money) or `none`. A real one implements `apps/api/src/billing/provider.ts`.
2. **Never deployed.** `deploy/` is written; nothing has run on real servers.
3. **Not tried on real phones**, Safari in particular (`docs/mobile.md` §7).
4. **Push delivery is untested** against a real push service.

## Working here

- A feature is done with tests, error handling, a security look, docs and a
  phone-sized check (`docs/roadmap.md`).
- `apps/e2e/demo` rehearses the demonstration. If a screen in it changes, change
  `docs/demo.md` and `docs/demo.ru.md` too.
- Comments explain why, usually by naming what went wrong otherwise.
- Update `docs/roadmap.md` when something on its open list gets built, and
  `docs/api.md` when a route changes.
