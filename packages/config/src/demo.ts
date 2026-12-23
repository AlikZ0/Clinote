/**
 * Accounts that `pnpm demo` creates at start and the demo build prints on its
 * dashboard (docs/demo.md). The password is public: nothing but the demo server
 * may ever create these. `.example` can never be anybody's real address.
 */
export const DEMO_PASSWORD = 'clinote-demo'

export const DEMO_ACCOUNTS = [
  { role: 'owner', email: 'owner@clinote.example' },
  { role: 'doctor', email: 'doctor@clinote.example' },
] as const
