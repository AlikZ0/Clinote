/**
 * Organizations: the billing and identity boundary (Phase 18/19).
 *
 * These cover the invitation path end to end, because every step of it was
 * broken at once when it shipped: the plan limit read a free-plan entitlement
 * no matter what the organization paid for, the "already a member" check asked
 * about the inviter instead of the invitee, and the token was hashed, stored
 * and then dropped, so no invitation could ever be accepted.
 */
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app'
import { loadEnv } from '../env'
import { createMemoryEmailSender } from '../notifications/senders'
import type { DeviceRecord, Storage } from '../storage'
import { closeTestStorage, createTestStorage } from '../test/storage'

let app: FastifyInstance
let storage: Storage
let email: ReturnType<typeof createMemoryEmailSender>

interface Account {
  id: string
  token: string
  email: string
}

const auth = (account: Account) => ({ authorization: `Bearer ${account.token}` })

async function register(address: string): Promise<Account> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: { email: address, password: 'correct horse battery staple' },
  })
  const body = response.json()
  return { id: body.user.id, token: body.tokens.accessToken, email: address }
}

/** A team on an organization is what the Business plan pays for. */
async function makeBusiness(organizationId: string): Promise<void> {
  await storage.stores.subscriptions.upsert({
    userId: null,
    organizationId,
    planId: 'business',
    status: 'active',
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  })
}

async function createOrg(account: Account, slug: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/organizations',
    headers: auth(account),
    payload: { name: `Practice ${slug}`, slug },
  })
  expect(response.statusCode).toBe(201)
  return response.json().organization.id
}

async function invite(
  account: Account,
  organizationId: string,
  address: string,
  role: 'admin' | 'billing' = 'admin',
) {
  return app.inject({
    method: 'POST',
    url: `/api/v1/organizations/${organizationId}/invites`,
    headers: auth(account),
    payload: { email: address, role },
  })
}

beforeEach(async () => {
  storage = await createTestStorage()
  email = createMemoryEmailSender()
  app = await buildApp({
    env: loadEnv({ ...process.env, NODE_ENV: 'test', JWT_SECRET: 'x'.repeat(32) }),
    storage,
    email,
  })
})

afterEach(async () => {
  await app.close()
  await storage.close()
})

afterAll(closeTestStorage)

describe('organization invitations', () => {
  it('lets a paid organization invite someone, and the invitation can be accepted', async () => {
    const owner = await register('owner-a@example.com')
    const colleague = await register('colleague-a@example.com')
    const organizationId = await createOrg(owner, 'practice-a')
    await makeBusiness(organizationId)

    const created = await invite(owner, organizationId, colleague.email)
    expect(created.statusCode).toBe(201)

    // Outside production the token comes back in the response; a deployment
    // with a mail server reads it out of the message instead.
    const token = created.json().token
    expect(token).toBeTruthy()
    expect(email.sent.at(-1)?.to).toBe(colleague.email)

    const accepted = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/invites/${token}/accept`,
      headers: auth(colleague),
    })
    expect(accepted.statusCode).toBe(200)

    const members = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/${organizationId}/members`,
      headers: auth(owner),
    })
    expect(members.json().members).toHaveLength(2)
  })

  it('refuses a second invitation to somebody who already joined', async () => {
    const owner = await register('owner-b@example.com')
    const colleague = await register('colleague-b@example.com')
    const organizationId = await createOrg(owner, 'practice-b')
    await makeBusiness(organizationId)

    const first = await invite(owner, organizationId, colleague.email)
    await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/invites/${first.json().token}/accept`,
      headers: auth(colleague),
    })

    const second = await invite(owner, organizationId, colleague.email)
    expect(second.statusCode).toBe(422)
  })

  it('refuses a second outstanding invitation to the same address', async () => {
    const owner = await register('owner-c@example.com')
    const organizationId = await createOrg(owner, 'practice-c')
    await makeBusiness(organizationId)

    expect((await invite(owner, organizationId, 'pending-c@example.com')).statusCode).toBe(201)
    expect((await invite(owner, organizationId, 'pending-c@example.com')).statusCode).toBe(422)
  })

  it('stops a free organization at its plan limit, and says so as payment required', async () => {
    const owner = await register('owner-d@example.com')
    const organizationId = await createOrg(owner, 'practice-d')

    const refused = await invite(owner, organizationId, 'colleague-d@example.com')
    expect(refused.statusCode).toBe(402)
    expect(refused.json().error.code).toBe('member_limit_reached')
  })

  it('counts outstanding invitations against the limit', async () => {
    const owner = await register('owner-e@example.com')
    const organizationId = await createOrg(owner, 'practice-e')
    // Pro seats one person: the owner. An invitation must not slip past that
    // just because nobody has accepted it yet.
    await storage.stores.subscriptions.upsert({
      userId: null,
      organizationId,
      planId: 'pro',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    })

    expect((await invite(owner, organizationId, 'colleague-e@example.com')).statusCode).toBe(402)
  })

  it('reports a stale invitation as gone, not as a server fault', async () => {
    const owner = await register('owner-f@example.com')
    const colleague = await register('colleague-f@example.com')
    const organizationId = await createOrg(owner, 'practice-f')
    await makeBusiness(organizationId)

    const created = await invite(owner, organizationId, colleague.email)
    const token = created.json().token

    const first = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/invites/${token}/accept`,
      headers: auth(colleague),
    })
    expect(first.statusCode).toBe(200)

    const replay = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/invites/${token}/accept`,
      headers: auth(colleague),
    })
    expect(replay.statusCode).toBe(410)
    expect(replay.json().error.code).toBe('invite_invalid')
  })

  it('refuses an invitation forwarded to somebody else', async () => {
    const owner = await register('owner-g@example.com')
    const invited = await register('invited-g@example.com')
    const stranger = await register('stranger-g@example.com')
    const organizationId = await createOrg(owner, 'practice-g')
    await makeBusiness(organizationId)

    const created = await invite(owner, organizationId, invited.email)
    const forwarded = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/invites/${created.json().token}/accept`,
      headers: auth(stranger),
    })

    expect(forwarded.statusCode).toBe(410)
  })
})

describe('organization permissions', () => {
  it('answers a non-member with 403, not 500', async () => {
    const owner = await register('owner-h@example.com')
    const outsider = await register('outsider-h@example.com')
    const organizationId = await createOrg(owner, 'practice-h')

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/${organizationId}`,
      headers: auth(outsider),
    })
    expect(response.statusCode).toBe(403)
    expect(response.json().error.code).toBe('forbidden')
  })

  it('answers a member whose role does not reach the action with 403, not 500', async () => {
    const owner = await register('owner-i@example.com')
    const accountant = await register('accountant-i@example.com')
    const organizationId = await createOrg(owner, 'practice-i')
    await makeBusiness(organizationId)

    const created = await invite(owner, organizationId, accountant.email, 'billing')
    await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/invites/${created.json().token}/accept`,
      headers: auth(accountant),
    })

    // 'billing' may read the plan; it may not bring in new people.
    const refused = await invite(accountant, organizationId, 'someone-i@example.com')
    expect(refused.statusCode).toBe(403)
    expect(refused.json().error.code).toBe('forbidden')
  })

  it('does not tell a stranger whether an organization exists beyond 403/404', async () => {
    const outsider = await register('outsider-j@example.com')
    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}`,
      headers: auth(outsider),
    })
    expect(response.statusCode).toBe(404)
  })
})

/** Invites, accepts, and hands back the account that joined. */
async function joinAs(
  owner: Account,
  organizationId: string,
  address: string,
  role: 'admin' | 'billing',
): Promise<Account> {
  const account = await register(address)
  const created = await invite(owner, organizationId, address, role)
  const accepted = await app.inject({
    method: 'POST',
    url: `/api/v1/organizations/invites/${created.json().token}/accept`,
    headers: auth(account),
  })
  expect(accepted.statusCode).toBe(200)
  return account
}

const call = (
  account: Account,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  payload?: object,
) => app.inject({ method, url: `/api/v1/organizations/${path}`, headers: auth(account), payload })

describe('the owner of an organization', () => {
  it('cannot be demoted or removed by an admin', async () => {
    const owner = await register('owner-k@example.com')
    const id = await createOrg(owner, 'practice-k')
    await makeBusiness(id)
    const admin = await joinAs(owner, id, 'admin-k@example.com', 'admin')

    const demoted = await call(admin, 'PATCH', `${id}/members/${owner.id}/role`, {
      role: 'billing',
    })
    const removed = await call(admin, 'DELETE', `${id}/members/${owner.id}`)

    expect(demoted.statusCode).toBe(403)
    expect(removed.statusCode).toBe(403)
    expect((await storage.stores.organizations.findMember(id, owner.id))?.role).toBe('owner')
  })

  it('cannot walk out, while anyone else can', async () => {
    const owner = await register('owner-l@example.com')
    const id = await createOrg(owner, 'practice-l')
    await makeBusiness(id)
    const accountant = await joinAs(owner, id, 'acc-l@example.com', 'billing')

    expect((await call(owner, 'DELETE', `${id}/members/${owner.id}`)).statusCode).toBe(403)
    // 'billing' may not manage members, and needs no permission to leave.
    expect((await call(accountant, 'DELETE', `${id}/members/${accountant.id}`)).statusCode).toBe(
      200,
    )
    expect((await call(accountant, 'GET', id)).statusCode).toBe(403)
  })
})

describe('managing invitations', () => {
  it('lists and withdraws them, and a withdrawn code stops working', async () => {
    const owner = await register('owner-m@example.com')
    const invited = await register('invited-m@example.com')
    const id = await createOrg(owner, 'practice-m')
    await makeBusiness(id)
    const { token } = (await invite(owner, id, invited.email)).json()

    const [pending] = (await call(owner, 'GET', `${id}/invites`)).json().invites
    expect(pending.email).toBe(invited.email)
    expect((await call(owner, 'DELETE', `${id}/invites/${pending.id}`)).statusCode).toBe(204)
    expect((await call(invited, 'POST', `invites/${token}/accept`)).statusCode).toBe(410)
  })

  it('will not withdraw an invitation of another organization', async () => {
    const owner = await register('owner-n@example.com')
    const other = await register('other-n@example.com')
    const id = await createOrg(owner, 'practice-n')
    const otherId = await createOrg(other, 'practice-n2')
    await makeBusiness(id)
    const inviteId = (await invite(owner, id, 'x-n@example.com')).json().invite.id

    expect((await call(other, 'DELETE', `${otherId}/invites/${inviteId}`)).statusCode).toBe(404)
    expect((await call(owner, 'GET', `${id}/invites`)).json().invites).toHaveLength(1)
  })

  it('lets somebody be invited again once their invitation has expired', async () => {
    const owner = await register('owner-o@example.com')
    const id = await createOrg(owner, 'practice-o')
    await makeBusiness(id)
    await storage.stores.organizations.createInvite({
      id: '11111111-1111-4111-8111-111111111111',
      organizationId: id,
      email: 'late-o@example.com',
      role: 'admin',
      tokenHash: 'expired',
      invitedBy: owner.id,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
      acceptedAt: null,
      createdAt: new Date().toISOString(),
    })

    expect((await call(owner, 'GET', `${id}/invites`)).json().invites).toHaveLength(0)
    expect((await invite(owner, id, 'late-o@example.com')).statusCode).toBe(201)
  })
})

describe('changing an organization', () => {
  it('changes only what was sent, and never returns its settings', async () => {
    const owner = await register('owner-p@example.com')
    const id = await createOrg(owner, 'practice-p')

    const slugged = await call(owner, 'PATCH', id, {
      slug: 'practice-p-new',
      settings: { ssoClientId: 'secret-client' },
    })
    expect(slugged.statusCode).toBe(200)
    expect(slugged.json().organization).toMatchObject({
      name: 'Practice practice-p',
      slug: 'practice-p-new',
    })
    expect(slugged.body).not.toContain('secret-client')
  })

  it('refuses a slug somebody else has', async () => {
    const owner = await register('owner-q@example.com')
    const id = await createOrg(owner, 'practice-q')
    await createOrg(owner, 'practice-q2')
    expect((await call(owner, 'PATCH', id, { slug: 'practice-q2' })).statusCode).toBe(422)
  })
})

describe('the organization log', () => {
  it('records what happened without the addresses involved, and pages', async () => {
    const owner = await register('owner-r@example.com')
    const id = await createOrg(owner, 'practice-r')
    await makeBusiness(id)
    const member = await joinAs(owner, id, 'member-r@example.com', 'billing')
    await call(owner, 'PATCH', `${id}/members/${member.id}/role`, { role: 'admin' })
    await call(owner, 'DELETE', `${id}/members/${member.id}`)

    const { events } = (await call(owner, 'GET', `${id}/audit`)).json()
    expect(events.map((event: { action: string }) => event.action)).toEqual([
      'MEMBER_REMOVED',
      'ROLE_CHANGED',
      'MEMBER_JOINED',
      'MEMBER_INVITED',
      'ORG_CREATED',
    ])
    expect(events[1].details).toEqual({ from: 'billing', to: 'admin' })
    expect(JSON.stringify(events.map((e: { details: unknown }) => e.details))).not.toContain('@')

    const older = await call(owner, 'GET', `${id}/audit?limit=2&before=${events[2].id}`)
    expect(older.json().events.map((event: { action: string }) => event.action)).toEqual([
      'MEMBER_INVITED',
      'ORG_CREATED',
    ])
  })

  it('is closed to outsiders', async () => {
    const owner = await register('owner-s@example.com')
    const outsider = await register('outsider-s@example.com')
    const id = await createOrg(owner, 'practice-s')
    for (const path of ['audit', 'overview', 'invites', 'members']) {
      expect((await call(outsider, 'GET', `${id}/${path}`)).statusCode, path).toBe(403)
    }
  })
})

describe('organizations, workspaces and plans', () => {
  const sealedKey = { senderPublicKey: 'AAAA', salt: 'AAAA', iv: 'AAAA', key: 'AAAA' }

  async function buyBusiness(account: Account): Promise<void> {
    await storage.stores.subscriptions.upsert({
      userId: account.id,
      planId: 'business',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    })
  }

  const createWorkspace = (account: Account, name: string, organizationId?: string) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/workspaces',
      headers: auth(account),
      payload: { id: randomUUID(), name, organizationId, sealedKey },
    })

  it('covers the first organization of somebody who bought a plan, and only that one', async () => {
    const owner = await register('owner-t@example.com')
    await buyBusiness(owner)
    const first = await createOrg(owner, 'practice-t')
    const second = await createOrg(owner, 'practice-t2')

    expect((await call(owner, 'GET', `${first}/overview`)).json().plan.id).toBe('business')
    expect((await call(owner, 'GET', `${second}/overview`)).json().plan.id).toBe('free')
  })

  it('brings existing workspaces into a first organization', async () => {
    const owner = await register('owner-u@example.com')
    await buyBusiness(owner)
    expect((await createWorkspace(owner, 'Main')).statusCode).toBe(201)
    const id = await createOrg(owner, 'practice-u')

    const { workspaces } = (await call(owner, 'GET', `${id}/overview`)).json()
    expect(workspaces).toMatchObject([{ name: 'Main', memberCount: 1 }])
  })

  it('puts a workspace where the request says, but only for a member', async () => {
    const owner = await register('owner-v@example.com')
    const stranger = await register('stranger-v@example.com')
    await buyBusiness(owner)
    await createOrg(owner, 'practice-v')
    const second = await createOrg(owner, 'practice-v2')
    const foreign = await createOrg(stranger, 'practice-v3')

    expect((await createWorkspace(owner, 'Branch', second)).statusCode).toBe(201)
    expect((await createWorkspace(owner, 'Intruder', foreign)).statusCode).toBe(403)
    expect((await call(owner, 'GET', `${second}/overview`)).json().workspaces).toHaveLength(1)
  })

  it('measures devices and encrypted bytes across its workspaces only', async () => {
    const owner = await register('owner-w@example.com')
    await buyBusiness(owner)
    const id = await createOrg(owner, 'practice-w')
    const workspaceId = (await createWorkspace(owner, 'Main')).json().workspace.id
    const deviceId = randomUUID()
    const now = new Date().toISOString()
    await storage.stores.devices.upsert({
      id: deviceId,
      userId: owner.id,
      name: 'Desk',
      platform: 'web',
      createdAt: now,
      lastSeen: now,
      revokedAt: null,
    } as DeviceRecord)
    const envelope = (bytes: number) => ({
      operationId: randomUUID(),
      entityType: 'client',
      entityId: randomUUID(),
      operation: 'put' as const,
      hlc: `000000000000001:00000:${deviceId}`,
      baseHlc: null,
      deviceId,
      payload: Buffer.alloc(bytes, 1).toString('base64'),
    })
    await storage.stores.sync.append({ userId: owner.id, workspaceId }, [
      envelope(100),
      envelope(23),
    ])
    // The owner's personal stream is not the organization's business.
    await storage.stores.sync.append({ userId: owner.id, workspaceId: null }, [envelope(5000)])

    const { usage } = (await call(owner, 'GET', `${id}/overview`)).json()
    expect(usage).toEqual({ members: 1, workspaces: 1, devices: 1, storageBytes: 123 })
  })
})
