/**
 * Organizations: who pays, and who may manage that (docs/architecture.md).
 *
 * Nothing here opens a dataset or touches a key. A member of an organization
 * sees counts, sizes and names of workspaces, never a record inside one — that
 * takes membership of the workspace itself (`useWorkspace`).
 */
import type {
  OrganizationAuditEvent,
  OrganizationOverview,
  OrganizationPermission,
  OrganizationRole,
} from '@clinote/types'
import { canOrg } from '@clinote/types'
import { organizationSlug } from '~/utils/slug'

export interface OrganizationSummary {
  id: string
  name: string
  slug: string
  role: OrganizationRole
  memberCount: number
  createdAt: string
}

export interface OrganizationMemberView {
  userId: string
  email: string | null
  name: string | null
  role: OrganizationRole
  joinedAt: string | null
}

export interface OrganizationInviteView {
  id: string
  email: string
  role: OrganizationRole
  expiresAt: string
}

export const ORGANIZATION_AUDIT_PAGE = 50

export function useOrganization() {
  const organizations = useState<OrganizationSummary[]>('organization.list', () => [])
  const activeId = useState<string | null>('organization.active', () => null)
  const busy = useState('organization.busy', () => false)
  const errorMessage = useState<string | null>('organization.error', () => null)

  const api = useApi()

  const active = computed(
    () => organizations.value.find((item) => item.id === activeId.value) ?? null,
  )

  /** Decides what to show. The server checks the same thing again. */
  function allows(permission: OrganizationPermission): boolean {
    return active.value !== null && canOrg(active.value.role, permission)
  }

  async function run<T>(operation: () => Promise<T>): Promise<T | null> {
    busy.value = true
    errorMessage.value = null
    try {
      return await operation()
    } catch (error) {
      errorMessage.value = describeError(error)
      return null
    } finally {
      busy.value = false
    }
  }

  const succeeded = async (operation: () => Promise<unknown>): Promise<boolean> =>
    (await run(async () => {
      await operation()
      return true
    })) === true

  async function fetchList(): Promise<void> {
    const result = await api.request<{ organizations: OrganizationSummary[] }>('/organizations')
    organizations.value = result.organizations
    if (!active.value) activeId.value = result.organizations[0]?.id ?? null
  }

  const refresh = () => succeeded(fetchList)

  function create(name: string): Promise<boolean> {
    return succeeded(async () => {
      const { organization } = await api.request<{ organization: OrganizationSummary }>(
        '/organizations',
        { method: 'POST', body: { name, slug: organizationSlug(name) } },
      )
      await fetchList()
      activeId.value = organization.id
    })
  }

  function rename(name: string): Promise<boolean> {
    return succeeded(async () => {
      await api.request(`/organizations/${activeId.value}`, { method: 'PATCH', body: { name } })
      await fetchList()
    })
  }

  function join(token: string): Promise<boolean> {
    return succeeded(async () => {
      const { organization } = await api.request<{ organization: { id: string } }>(
        `/organizations/invites/${encodeURIComponent(token)}/accept`,
        { method: 'POST' },
      )
      await fetchList()
      activeId.value = organization.id
    })
  }

  /** Everything the screen shows, so that it never mixes two organizations. */
  function load(id: string) {
    return run(async () => {
      const [overview, members, invites, audit] = await Promise.all([
        api.request<OrganizationOverview>(`/organizations/${id}/overview`),
        api.request<{ members: OrganizationMemberView[] }>(`/organizations/${id}/members`),
        allows('members.invite')
          ? api.request<{ invites: OrganizationInviteView[] }>(`/organizations/${id}/invites`)
          : { invites: [] },
        fetchAudit(id),
      ])
      return { overview, members: members.members, invites: invites.invites, events: audit }
    })
  }

  async function fetchAudit(id: string, before?: string): Promise<OrganizationAuditEvent[]> {
    const cursor = before ? `&before=${before}` : ''
    const result = await api.request<{ events: OrganizationAuditEvent[] }>(
      `/organizations/${id}/audit?limit=${ORGANIZATION_AUDIT_PAGE}${cursor}`,
    )
    return result.events
  }

  const olderEvents = (before: string) => run(() => fetchAudit(activeId.value!, before))

  /** The code comes back only where no mail server delivers it. */
  function invite(email: string, role: OrganizationRole) {
    return run(() =>
      api.request<{ token?: string }>(`/organizations/${activeId.value}/invites`, {
        method: 'POST',
        body: { email, role },
      }),
    )
  }

  const revokeInvite = (id: string) =>
    succeeded(() =>
      api.request(`/organizations/${activeId.value}/invites/${id}`, { method: 'DELETE' }),
    )

  const changeRole = (userId: string, role: OrganizationRole) =>
    succeeded(() =>
      api.request(`/organizations/${activeId.value}/members/${userId}/role`, {
        method: 'PATCH',
        body: { role },
      }),
    )

  const removeMember = (userId: string) =>
    succeeded(() =>
      api.request(`/organizations/${activeId.value}/members/${userId}`, { method: 'DELETE' }),
    )

  return {
    organizations,
    activeId,
    active,
    busy,
    errorMessage,
    allows,
    refresh,
    create,
    rename,
    join,
    load,
    olderEvents,
    invite,
    revokeInvite,
    changeRole,
    removeMember,
  }
}
