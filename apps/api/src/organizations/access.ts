/** Who may act on an organization. The one place that answers it. */
import { AppError } from '@clinote/shared'
import { canOrg, type OrganizationPermission, type OrganizationRole } from '@clinote/types'
import type { OrganizationRecord, Stores } from '../storage/ports'

/**
 * Require the caller to be a member of an organization with a specific permission.
 *
 * Both failures are `forbidden`. "You are not a member" and "your role does not
 * allow this" are the same 403 to the caller, and inventing a code outside
 * ERROR_CODES made app.ts fall through to 500 — a permission check reported as a
 * server fault, in the response and in the log alike.
 *
 * @throws AppError('not_found') if the organization does not exist
 * @throws AppError('forbidden') if the caller is not a member, or their role
 *   does not grant the permission
 */
export async function requireOrgMembership(
  stores: Stores,
  organizationId: string,
  userId: string,
  permission?: OrganizationPermission,
): Promise<{ organization: OrganizationRecord; role: OrganizationRole }> {
  const org = await stores.organizations.findById(organizationId)
  if (!org) {
    throw new AppError('not_found', { message: 'Organization not found' })
  }

  const member = await stores.organizations.findMember(organizationId, userId)
  if (!member || !member.joinedAt) {
    throw new AppError('forbidden', {
      message: 'You are not a member of this organization',
    })
  }

  if (permission && !canOrg(member.role, permission)) {
    throw new AppError('forbidden', {
      message: `Your role (${member.role}) does not allow ${permission}`,
    })
  }

  return { organization: org, role: member.role }
}
