# Clinote

Local-first practice management.

> **Free** — your data, your device.
> **Pro** — your data, everywhere, always protected.
> **Business** — your clinic, your team, one workspace.

The system of record is IndexedDB on the user's device. The cloud is an
optional, zero-knowledge replication and backup layer unlocked by a paid plan.
Read [`docs/architecture.md`](docs/architecture.md) before changing anything —
it holds the invariants the rest of the code depends on.

## Repository layout

```
apps/
  web/        Nuxt 4 PWA — UI, local core, sync client
  api/        Fastify — auth, entitlements, sync relay, backup metadata, billing
packages/
  types/      Entities, DTOs and zod schemas shared by web and api
  config/     Plan catalog defaults + FeatureAccessService
  crypto/     Web Crypto envelope encryption, key hierarchy
  backup/     Archive format, checksums, validation
  shared/     Ids, hybrid logical clock, error taxonomy, Result
deploy/       Dockerfiles, nginx and a production compose file
docs/         Architecture and specifications (start at docs/README.md)
```

## Requirements

- Node.js ≥ 22.12
- pnpm 10 (`corepack enable`)

TypeScript is pinned to 5.9 because typescript-eslint does not yet support
TypeScript 7.

## Getting started

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:up        # PostgreSQL on :5433 and S3 storage on :9100 (docker compose)
pnpm db:migrate   # schema + seed plan catalog
pnpm dev          # web on :3000, api on :3001
```

Without `apps/api/.env` the API uses an in-memory store, so `pnpm install && pnpm
dev` is enough to look around; everything is lost on restart. The example file
points it at the databases `pnpm db:up` starts. It refuses to start with the in-memory store in production.

Individually:

```bash
pnpm demo         # everything on localhost:4000 with sample data, see docs/demo.md
pnpm dev:web
pnpm dev:api
```

## Checks

```bash
pnpm verify       # typecheck + lint + test + build
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

The API suite runs once per storage adapter. Set `TEST_DATABASE_URL` to include
the PostgreSQL run:

```bash
TEST_DATABASE_URL=postgres://clinote:clinote@127.0.0.1:5433/clinote \
TEST_S3_ENDPOINT=http://127.0.0.1:9100 \
pnpm test
```

`TEST_S3_ENDPOINT` additionally runs the object-store suite against a real
S3-compatible service.

CI always sets it, so the adapter is never left untested there.

`pnpm --filter @clinote/web generate` produces the static SPA in
`apps/web/.output/public`, which is what gets deployed for the local-first app.

## Status

Phases 0–15 are complete: the local core, accounts, encrypted sync and backup,
notifications, billing flow, teams and security hardening. Organizations and
deployment files are in place. Not there yet: a real payment processor, a first
production deployment and testing on physical phones. What is open, and why,
lives in [`docs/roadmap.md`](docs/roadmap.md).

[`CLAUDE.md`](CLAUDE.md) is the short tour of the code for whoever, or whatever,
works on it next.
