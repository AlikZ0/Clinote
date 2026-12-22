/**
 * Organizations: billing and identity boundary (Phase 18 P0, docs/architecture.md).
 *
 * Organizations are distinct from workspaces:
 * - Organization = billing unit, SSO boundary, white-label container
 * - Workspace = data unit, encryption boundary, team dataset
 *
 * The route layer enforces: caller must be an org member, role allows the action,
 * and subscription plan grants the feature.
 */
import { createHash, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { AppError, nowIso } from '@clinote/shared'
import {
  createOrganizationRequestSchema,
  updateOrganizationRequestSchema,
  inviteOrganizationMemberRequestSchema,
  changeOrganizationRoleRequestSchema,
  type OrganizationOverview,
  type OrganizationRole,
} from '@clinote/types'
import { z } from 'zod'
import type { Env } from '../env'
import { resolveOrganizationEntitlement } from '../entitlements'
import type { EmailSender } from '../notifications/senders'
import { createRequireAuth, requireAuthContext } from '../plugins/authenticate'
import type { OrganizationRecord, Stores } from '../storage/ports'
import { recordOrganizationAudit } from '../workspaces/audit'
import { requireOrgMembership } from './access'

const INVITE_TTL_HOURS = 72
const AUDIT_PAGE_LIMIT = 100

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

/** What a member may see. `settings` stays behind: it holds SSO client ids. */
function toPublic(org: OrganizationRecord, role: OrganizationRole, memberCount: number) {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    role,
    logoUrl: org.logoUrl,
    primaryColor: org.primaryColor,
    secondaryColor: org.secondaryColor,
    customDomain: org.customDomain,
    memberCount,
    createdAt: org.createdAt,
  }
}

/**
 * The owner is not a role somebody can be given or lose here. Without this an
 * admin could demote or remove the person whose organization it is.
 */
async function requireNotOwner(stores: Stores, organizationId: string, userId: string) {
  const member = await stores.organizations.findMember(organizationId, userId)
  if (!member) throw new AppError('not_found', { message: 'Member not found' })
  if (member.role === 'owner') {
    throw new AppError('forbidden', {
      message: 'The owner of an organization cannot be changed or removed',
    })
  }
  return member
}

export async function registerOrganizationRoutes(
  app: FastifyInstance,
  options: { env: Env; stores: Stores; email?: EmailSender },
): Promise<void> {
  const requireAuth = createRequireAuth(options.env.JWT_SECRET)
  const { stores } = options

  /**
   * List organizations the user belongs to.
   */
  app.get('/api/v1/organizations', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const organizations = await stores.organizations.listForUser(userId)

    return {
      organizations: await Promise.all(
        organizations.map(async (org) => {
          const member = await stores.organizations.findMember(org.id, userId)
          return {
            id: org.id,
            name: org.name,
            slug: org.slug,
            role: member?.role ?? null,
            memberCount: await stores.organizations.countMembers(org.id),
            createdAt: org.createdAt,
          }
        }),
      ),
    }
  })

  /**
   * Create a new organization.
   *
   * The creator becomes the owner. If this is their only organization, the
   * workspaces they already own and that belong to none come with it — the same
   * rule a new workspace follows.
   */
  app.post('/api/v1/organizations', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = requireAuthContext(request)
    const body = createOrganizationRequestSchema.parse(request.body)

    // Check if slug is already taken
    const existing = await stores.organizations.findBySlug(body.slug)
    if (existing && !existing.deletedAt) {
      throw new AppError('validation_failed', {
        message: 'That organization slug is already in use',
      })
    }

    const now = nowIso()
    const org = await stores.organizations.create({
      id: randomUUID(),
      name: body.name,
      slug: body.slug,
      ownerUserId: userId,
      logoUrl: null,
      primaryColor: null,
      secondaryColor: null,
      customDomain: null,
      settings: {},
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    })

    // Add creator as owner
    await stores.organizations.putMember({
      organizationId: org.id,
      userId,
      role: 'owner',
      invitedAt: now,
      joinedAt: now,
    })

    await recordOrganizationAudit(stores, request, 'ORG_CREATED', {
      organizationId: org.id,
      userId,
    })

    if ((await stores.organizations.listForUser(userId)).length === 1) {
      for (const workspace of await stores.workspaces.listForUser(userId)) {
        if (workspace.ownerUserId !== userId || workspace.organizationId) continue
        await stores.workspaces.update(workspace.id, { organizationId: org.id })
        await recordOrganizationAudit(stores, request, 'WORKSPACE_ADDED', {
          organizationId: org.id,
          userId,
          resourceType: 'workspace',
          resourceId: workspace.id,
        })
      }
    }

    reply.status(201)
    return { organization: toPublic(org, 'owner', 1) }
  })

  /**
   * Get organization details.
   *
   * Requires membership. Does not return sensitive settings (SSO client id, etc).
   */
  app.get('/api/v1/organizations/:id', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const { id } = z.object({ id: z.uuid() }).parse(request.params)

    const { organization: org, role } = await requireOrgMembership(stores, id, userId)

    return {
      organization: toPublic(org, role, await stores.organizations.countMembers(id)),
    }
  })

  /** The plan, what is used of it, and by which workspaces. */
  app.get(
    '/api/v1/organizations/:id/overview',
    { preHandler: requireAuth },
    async (request): Promise<OrganizationOverview> => {
      const { userId } = requireAuthContext(request)
      const { id } = z.object({ id: z.uuid() }).parse(request.params)
      await requireOrgMembership(stores, id, userId, 'analytics.read')

      const entitlement = await resolveOrganizationEntitlement(stores, id)
      const plan = await stores.plans.findById(entitlement.planId)
      const workspaces = await stores.organizations.listWorkspaces(id)

      return {
        plan: {
          id: entitlement.planId,
          name: plan?.name ?? entitlement.planId,
          status: entitlement.status,
          expiresAt: entitlement.expiresAt,
        },
        usage: {
          members: entitlement.usage.members,
          devices: entitlement.usage.devices,
          storageBytes: entitlement.usage.storageBytes,
          workspaces: workspaces.length,
        },
        limits: {
          maxMembers: entitlement.limits.maxMembers ?? 0,
          maxWorkspaces: entitlement.limits.maxWorkspaces ?? 0,
        },
        workspaces: await Promise.all(
          workspaces.map(async (workspace) => ({
            id: workspace.id,
            name: workspace.name,
            memberCount: await stores.workspaces.countMembers(workspace.id),
            createdAt: workspace.createdAt,
          })),
        ),
      }
    },
  )

  app.get('/api/v1/organizations/:id/audit', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const { id } = z.object({ id: z.uuid() }).parse(request.params)
    const query = z
      .object({
        before: z
          .string()
          .regex(/^\d{1,18}$/)
          .optional(),
        limit: z.coerce.number().int().positive().max(AUDIT_PAGE_LIMIT).default(50),
      })
      .parse(request.query)
    await requireOrgMembership(stores, id, userId, 'audit.read')

    const events = await stores.organizations.listAudit(id, query)
    return {
      events: await Promise.all(
        events.map(async (event) => ({
          id: event.id,
          action: event.action,
          actorEmail: event.userId
            ? ((await stores.users.findById(event.userId))?.email ?? null)
            : null,
          resourceType: event.resourceType,
          resourceId: event.resourceId,
          details: event.details,
          createdAt: event.createdAt,
        })),
      ),
    }
  })

  /**
   * Update organization.
   *
   * Requires organization.manage permission (owner only).
   */
  app.patch('/api/v1/organizations/:id', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const { id } = z.object({ id: z.uuid() }).parse(request.params)
    const body = updateOrganizationRequestSchema.parse(request.body)

    const { role } = await requireOrgMembership(stores, id, userId, 'organization.manage')

    // Both are unique. Asking first turns a constraint violation, which is a
    // 500, into an answer the person can act on.
    const slugOwner = body.slug ? await stores.organizations.findBySlug(body.slug) : null
    if (slugOwner && slugOwner.id !== id) {
      throw new AppError('validation_failed', {
        message: 'That organization slug is already in use',
      })
    }
    const domain = body.branding?.customDomain
    const domainOwner = domain ? await stores.organizations.findByCustomDomain(domain) : null
    if (domainOwner && domainOwner.id !== id) {
      throw new AppError('validation_failed', { message: 'That domain is already in use' })
    }

    const updated = await stores.organizations.update(id, {
      name: body.name,
      slug: body.slug,
      logoUrl: body.branding?.logoUrl,
      primaryColor: body.branding?.primaryColor,
      secondaryColor: body.branding?.secondaryColor,
      customDomain: body.branding?.customDomain,
      settings: body.settings ? JSON.parse(JSON.stringify(body.settings)) : undefined,
    })

    await recordOrganizationAudit(stores, request, 'ORG_UPDATED', {
      organizationId: id,
      userId,
      details: { fields: Object.keys(body) },
    })

    return {
      organization: toPublic(updated, role, await stores.organizations.countMembers(id)),
    }
  })

  /**
   * List organization members.
   *
   * Requires membership. Returns role, but not sensitive billing data.
   */
  app.get('/api/v1/organizations/:id/members', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const { id } = z.object({ id: z.uuid() }).parse(request.params)

    await requireOrgMembership(stores, id, userId)

    const members = await stores.organizations.listMembers(id)

    return {
      members: await Promise.all(
        members.map(async (member) => {
          const user = await stores.users.findById(member.userId)
          return {
            userId: member.userId,
            email: user?.email ?? null,
            name: user?.name ?? null,
            role: member.role,
            joinedAt: member.joinedAt,
          }
        }),
      ),
    }
  })

  /**
   * Invite a member to the organization.
   *
   * Requires members.invite permission (admin+).
   * Generates a one-time token valid for 72 hours.
   */
  app.post(
    '/api/v1/organizations/:id/invites',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = requireAuthContext(request)
      const { id } = z.object({ id: z.uuid() }).parse(request.params)
      const body = inviteOrganizationMemberRequestSchema.parse(request.body)

      const { organization } = await requireOrgMembership(stores, id, userId, 'members.invite')

      // Check plan allows additional members
      const entitlement = await resolveOrganizationEntitlement(stores, id)
      const members = await stores.organizations.countMembers(id)
      const outstanding = []
      for (const candidate of await stores.organizations.listPendingInvites(id)) {
        // An expired invitation can never be accepted, so it must not hold a
        // seat, nor stop the same person from being invited again.
        if (new Date(candidate.expiresAt) < new Date()) {
          await stores.organizations.deleteInvite(candidate.id)
        } else {
          outstanding.push(candidate)
        }
      }
      const maxMembers = entitlement.limits.maxMembers ?? 0
      // Pending invites count: otherwise the limit is trivially exceeded by
      // inviting everyone at once and letting them accept later.
      if (members + outstanding.length >= maxMembers) {
        throw new AppError('member_limit_reached', {
          message: 'This organization has reached the number of people its plan allows',
          details: { limit: maxMembers },
        })
      }

      // The person being invited is the one named in the body. Checking the
      // caller here asked whether the inviter was a member — which the
      // permission check above has already established — so every invite was
      // rejected and no invitee was ever actually checked.
      const invitee = await stores.users.findByEmail(body.email)
      if (invitee && (await stores.organizations.findMember(id, invitee.id))) {
        throw new AppError('validation_failed', {
          message: 'That person is already a member of this organization',
        })
      }

      if (outstanding.some((candidate) => candidate.email === body.email)) {
        throw new AppError('validation_failed', {
          message: 'That person already has an invitation waiting',
        })
      }

      const token = randomUUID().toString().replace(/-/g, '')
      const tokenHash = hashToken(token)
      const now = nowIso()
      const expiresAt = new Date(new Date(now).getTime() + INVITE_TTL_HOURS * 3600000).toISOString()

      const invite = await stores.organizations.createInvite({
        id: randomUUID(),
        organizationId: id,
        email: body.email,
        role: body.role,
        tokenHash,
        invitedBy: userId,
        expiresAt,
        acceptedAt: null,
        createdAt: now,
      })

      // The organization name was chosen by the practice and the recipient was
      // named by a colleague. Nothing about the org's clinical data goes into
      // this message — org membership is billing, not records.
      await options.email?.send({
        to: body.email,
        subject: `You have been invited to ${organization.name} on Clinote`,
        text: [
          `You have been invited to help manage "${organization.name}" on Clinote.`,
          '',
          `Open Clinote and enter this invitation code: ${token}`,
          '',
          `The invitation expires in ${INVITE_TTL_HOURS} hours.`,
        ].join('\n'),
      })

      await recordOrganizationAudit(stores, request, 'MEMBER_INVITED', {
        organizationId: id,
        userId,
        resourceType: 'invite',
        resourceId: invite.id,
        details: { role: invite.role },
      })

      reply.status(201)
      return {
        invite: {
          id: invite.id,
          email: invite.email,
          role: invite.role,
          expiresAt: invite.expiresAt,
        },
        // Returned only where there is no mail server to read it from. Without
        // this the token was hashed, stored and dropped, and no invitation
        // could ever be accepted.
        token: options.env.NODE_ENV === 'production' ? undefined : token,
      }
    },
  )

  app.get('/api/v1/organizations/:id/invites', { preHandler: requireAuth }, async (request) => {
    const { userId } = requireAuthContext(request)
    const { id } = z.object({ id: z.uuid() }).parse(request.params)
    await requireOrgMembership(stores, id, userId, 'members.invite')

    const now = new Date()
    return {
      invites: (await stores.organizations.listPendingInvites(id))
        .filter((invite) => new Date(invite.expiresAt) >= now)
        .map((invite) => ({
          id: invite.id,
          email: invite.email,
          role: invite.role,
          expiresAt: invite.expiresAt,
        })),
    }
  })

  /** Withdraws an invitation; its code stops working at once. */
  app.delete(
    '/api/v1/organizations/:id/invites/:inviteId',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = requireAuthContext(request)
      const params = z.object({ id: z.uuid(), inviteId: z.uuid() }).parse(request.params)
      await requireOrgMembership(stores, params.id, userId, 'members.invite')

      // Looked up through the organization, so an id from another one is
      // simply not found rather than deleted.
      const pending = await stores.organizations.listPendingInvites(params.id)
      if (!pending.some((invite) => invite.id === params.inviteId)) {
        throw new AppError('not_found', { message: 'Invitation not found' })
      }

      await stores.organizations.deleteInvite(params.inviteId)
      await recordOrganizationAudit(stores, request, 'INVITE_REVOKED', {
        organizationId: params.id,
        userId,
        resourceType: 'invite',
        resourceId: params.inviteId,
      })

      reply.status(204)
      return null
    },
  )

  /**
   * Change a member's role.
   *
   * Requires members.manage permission (admin+).
   * Owner role cannot be changed through this endpoint (must transfer separately).
   */
  app.patch(
    '/api/v1/organizations/:id/members/:userId/role',
    { preHandler: requireAuth },
    async (request) => {
      const { userId: actorId } = requireAuthContext(request)
      const params = z.object({ id: z.uuid(), userId: z.uuid() }).parse(request.params)
      const body = changeOrganizationRoleRequestSchema.parse(request.body)

      await requireOrgMembership(stores, params.id, actorId, 'members.manage')

      const member = await requireNotOwner(stores, params.id, params.userId)

      const updated = await stores.organizations.putMember({
        ...member,
        role: body.role,
      })

      await recordOrganizationAudit(stores, request, 'ROLE_CHANGED', {
        organizationId: params.id,
        userId: actorId,
        resourceType: 'user',
        resourceId: params.userId,
        details: { from: member.role, to: body.role },
      })

      return { member: updated }
    },
  )

  /**
   * Remove a member from the organization.
   *
   * Requires members.manage permission (admin+), except to leave: nobody needs
   * permission for that. The owner can do neither.
   */
  app.delete(
    '/api/v1/organizations/:id/members/:userId',
    { preHandler: requireAuth },
    async (request) => {
      const { userId: actorId } = requireAuthContext(request)
      const params = z.object({ id: z.uuid(), userId: z.uuid() }).parse(request.params)

      const leaving = params.userId === actorId
      await requireOrgMembership(stores, params.id, actorId, leaving ? undefined : 'members.manage')
      await requireNotOwner(stores, params.id, params.userId)

      await stores.organizations.removeMember(params.id, params.userId)
      await recordOrganizationAudit(stores, request, 'MEMBER_REMOVED', {
        organizationId: params.id,
        userId: actorId,
        resourceType: 'user',
        resourceId: params.userId,
      })

      return { success: true }
    },
  )

  /**
   * Accept an organization invitation.
   *
   * Requires authentication. The authenticated user's email must match the
   * email the invitation was sent to.
   */
  app.post(
    '/api/v1/organizations/invites/:token/accept',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = requireAuthContext(request)
      const { token } = z.object({ token: z.string().min(32) }).parse(request.params)
      const tokenHash = hashToken(token)

      const invite = await stores.organizations.findInviteByTokenHash(tokenHash)
      if (!invite || invite.acceptedAt) {
        throw new AppError('invite_invalid', {
          message: 'This invitation is no longer valid. Ask for a new one.',
        })
      }

      if (new Date(invite.expiresAt) < new Date()) {
        throw new AppError('invite_invalid', {
          message: 'This invitation has expired. Ask for a new one.',
        })
      }

      // Possession of the token is not enough: a forwarded invitation must not let
      // a different person onto a practice's billing account.
      const user = await stores.users.findById(userId)
      if (!user || user.email !== invite.email) {
        throw new AppError('invite_invalid', {
          message: 'This invitation was issued to a different email address.',
        })
      }

      const now = nowIso()
      await stores.organizations.markInviteAccepted(invite.id, now)

      // Add user as member
      await stores.organizations.putMember({
        organizationId: invite.organizationId,
        userId,
        role: invite.role,
        invitedAt: invite.createdAt,
        joinedAt: now,
      })

      await recordOrganizationAudit(stores, request, 'MEMBER_JOINED', {
        organizationId: invite.organizationId,
        userId,
        resourceType: 'user',
        resourceId: userId,
        details: { role: invite.role },
      })

      reply.status(200)
      return {
        organization: { id: invite.organizationId },
        message: 'You have joined the organization',
      }
    },
  )
}
