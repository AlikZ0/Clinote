import { cp } from 'node:fs/promises'
import { defineConfig } from 'tsup'

export default defineConfig({
  // One image, several entrypoints (docs/deployment.md §1): the API, the worker
  // that delivers reminders, and the two steps a deploy runs before either.
  entry: {
    server: 'src/server.ts',
    worker: 'src/worker.ts',
    migrate: 'src/db/cli.ts',
    'migrate-users': 'src/cli/migrateUsers.ts',
  },
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  // Workspace packages are published as TypeScript source, so they are bundled
  // rather than externalized (docs/architecture.md §5).
  noExternal: [/^@clinote\//],
  clean: true,
  sourcemap: true,
  // Read from disk at run time, next to whichever file ended up holding
  // `migrate()` — and tsup emits every chunk flat into dist.
  async onSuccess() {
    await cp('src/db/migrations', 'dist/migrations', { recursive: true })
  },
})
