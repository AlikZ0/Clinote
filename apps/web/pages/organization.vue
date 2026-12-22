<script setup lang="ts">
/**
 * The organization screen: plan, people who manage it, workspaces, log.
 *
 * Kept apart from Team on purpose. Team is about who can open the records;
 * this is about who pays, and being here grants access to no record at all.
 */
import type { OrganizationAuditEvent, OrganizationOverview, OrganizationRole } from '@clinote/types'
import {
  ORGANIZATION_AUDIT_PAGE,
  type OrganizationInviteView,
  type OrganizationMemberView,
} from '~/composables/useOrganization'
import { formatBytes, formatDateTime } from '~/utils/format'

const { t } = useI18n()
const { isAuthenticated, user } = useAuth()
const organization = useOrganization()

const overview = ref<OrganizationOverview | null>(null)
const members = ref<OrganizationMemberView[]>([])
const invites = ref<OrganizationInviteView[]>([])
const events = ref<OrganizationAuditEvent[]>([])
const moreEvents = ref(false)

const newName = ref('')
const editedName = ref('')
const joinToken = ref('')
const inviteEmail = ref('')
const inviteRole = ref<OrganizationRole>('billing')
const inviteSent = ref(false)
const inviteToken = ref<string | null>(null)
const removing = ref<string | null>(null)

const roleOptions: OrganizationRole[] = ['admin', 'billing']

const seatsLeft = computed(
  () =>
    overview.value !== null &&
    overview.value.usage.members + invites.value.length < overview.value.limits.maxMembers,
)

watch(isAuthenticated, (signedIn) => signedIn && organization.refresh(), { immediate: true })
watch(
  organization.activeId,
  () => {
    overview.value = null
    inviteSent.value = false
    inviteToken.value = null
    removing.value = null
    void load()
  },
  { immediate: true },
)

async function load(): Promise<void> {
  const id = organization.activeId.value
  if (!id) return
  const result = await organization.load(id)
  // Somebody may have picked another organization while this was on its way.
  if (!result || organization.activeId.value !== id) return

  overview.value = result.overview
  members.value = result.members
  invites.value = result.invites
  events.value = result.events
  moreEvents.value = result.events.length === ORGANIZATION_AUDIT_PAGE
  editedName.value = organization.active.value?.name ?? ''
}

async function create(): Promise<void> {
  if (await organization.create(newName.value.trim())) newName.value = ''
}

async function join(): Promise<void> {
  if (await organization.join(joinToken.value.trim())) joinToken.value = ''
}

async function rename(): Promise<void> {
  if (await organization.rename(editedName.value.trim())) await load()
}

async function sendInvite(): Promise<void> {
  inviteSent.value = false
  const result = await organization.invite(inviteEmail.value.trim(), inviteRole.value)
  if (!result) return
  inviteSent.value = true
  inviteToken.value = result.token ?? null
  inviteEmail.value = ''
  await load()
}

async function revoke(id: string): Promise<void> {
  if (await organization.revokeInvite(id)) await load()
}

async function changeRole(userId: string, role: OrganizationRole): Promise<void> {
  // Reloaded either way: a refused change must not stay on screen as if it held.
  await organization.changeRole(userId, role)
  const refused = organization.errorMessage.value
  await load()
  organization.errorMessage.value ??= refused
}

async function remove(userId: string): Promise<void> {
  removing.value = null
  if (!(await organization.removeMember(userId))) return
  if (userId === user.value?.id) {
    organization.activeId.value = null
    await organization.refresh()
  } else {
    await load()
  }
}

async function loadOlder(): Promise<void> {
  const last = events.value.at(-1)
  if (!last) return
  const older = await organization.olderEvents(last.id)
  if (!older) return
  events.value.push(...older)
  moreEvents.value = older.length === ORGANIZATION_AUDIT_PAGE
}

/** Offered to managers for others, and to anyone but the owner for themselves. */
function canRemove(member: OrganizationMemberView): boolean {
  if (member.role === 'owner') return false
  return member.userId === user.value?.id || organization.allows('members.manage')
}

/** An action this build does not know yet is shown as it came. */
function describeAction(action: string): string {
  const key = `organizationAudit.${action}` as Parameters<typeof t>[0]
  const translated = t(key)
  return translated === key ? action : translated
}
</script>

<template>
  <section class="stack">
    <header class="stack stack--tight">
      <h1>{{ t('organization.title') }}</h1>
      <p class="hint">{{ t('organization.intro') }}</p>
    </header>

    <div v-if="!isAuthenticated" class="card">
      <p class="hint">{{ t('organization.signInFirst') }}</p>
      <NuxtLink to="/auth/login" class="button button--primary">{{ t('common.signIn') }}</NuxtLink>
    </div>

    <template v-else>
      <p v-if="organization.errorMessage.value" class="alert" role="alert">
        {{ organization.errorMessage.value }}
      </p>

      <label v-if="organization.organizations.value.length > 1" class="field">
        <span>{{ t('organization.choose') }}</span>
        <select v-model="organization.activeId.value" class="input">
          <option v-for="item in organization.organizations.value" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </select>
      </label>

      <template v-if="organization.active.value && overview">
        <div class="card stack stack--tight">
          <h2>{{ organization.active.value.name }}</h2>
          <dl class="details">
            <dt>{{ t('organization.plan') }}</dt>
            <dd>{{ overview.plan.name }}</dd>
            <dt>{{ t('organization.yourRole') }}</dt>
            <dd>{{ t(`organization.role.${organization.active.value.role}` as never) }}</dd>
            <dt>{{ t('organization.members') }}</dt>
            <dd>
              {{
                t('organization.ofLimit', {
                  used: overview.usage.members,
                  limit: overview.limits.maxMembers,
                })
              }}
            </dd>
            <dt>{{ t('organization.workspaces') }}</dt>
            <dd>{{ overview.usage.workspaces }}</dd>
            <dt>{{ t('organization.devices') }}</dt>
            <dd>{{ overview.usage.devices }}</dd>
            <dt>{{ t('organization.data') }}</dt>
            <dd>{{ formatBytes(overview.usage.storageBytes) }}</dd>
          </dl>
          <p class="hint">{{ t('organization.usageNote') }}</p>
          <NuxtLink v-if="organization.active.value.role === 'owner'" to="/settings" class="button">
            {{ t('organization.managePlan') }}
          </NuxtLink>
        </div>

        <div class="card stack stack--tight">
          <h2>{{ t('organization.members') }}</h2>
          <ul class="list">
            <li v-for="member in members" :key="member.userId" class="list-item">
              <span>
                <span class="list-item__title">{{ member.email ?? member.userId }}</span>
                <br />
                <span class="list-item__meta">
                  {{ t(`organization.role.${member.role}` as never) }}
                </span>
              </span>
              <div class="row wrap">
                <select
                  v-if="organization.allows('members.manage') && member.role !== 'owner'"
                  class="input input--compact"
                  :aria-label="t('organization.roleLabel')"
                  :value="member.role"
                  :disabled="organization.busy.value"
                  @change="
                    changeRole(
                      member.userId,
                      ($event.target as HTMLSelectElement).value as OrganizationRole,
                    )
                  "
                >
                  <option v-for="option in roleOptions" :key="option" :value="option">
                    {{ t(`organization.role.${option}` as never) }}
                  </option>
                </select>
                <template v-if="canRemove(member)">
                  <button
                    v-if="removing !== member.userId"
                    type="button"
                    class="button button--quiet"
                    @click="removing = member.userId"
                  >
                    {{
                      member.userId === user?.id
                        ? t('organization.leave')
                        : t('organization.remove')
                    }}
                  </button>
                  <button
                    v-else
                    type="button"
                    class="button button--danger"
                    @click="remove(member.userId)"
                  >
                    {{ t('organization.confirm') }}
                  </button>
                </template>
              </div>
            </li>
          </ul>
        </div>

        <div v-if="organization.allows('members.invite')" class="card stack stack--tight">
          <h2>{{ t('organization.inviteTitle') }}</h2>
          <p class="hint">{{ t('organization.inviteBody') }}</p>

          <ul v-if="invites.length > 0" class="list">
            <li v-for="invite in invites" :key="invite.id" class="list-item">
              <span>
                <span class="list-item__title">{{ invite.email }}</span>
                <br />
                <span class="list-item__meta">
                  {{ t(`organization.role.${invite.role}` as never) }} ·
                  {{ t('organization.expires', { date: formatDateTime(invite.expiresAt) }) }}
                </span>
              </span>
              <button type="button" class="button button--quiet" @click="revoke(invite.id)">
                {{ t('organization.revoke') }}
              </button>
            </li>
          </ul>

          <form v-if="seatsLeft" class="stack stack--tight" @submit.prevent="sendInvite">
            <label class="field">
              <span>{{ t('common.email') }}</span>
              <input v-model="inviteEmail" class="input" type="email" autocomplete="off" required />
            </label>
            <label class="field">
              <span>{{ t('organization.roleLabel') }}</span>
              <select v-model="inviteRole" class="input">
                <option v-for="option in roleOptions" :key="option" :value="option">
                  {{ t(`organization.role.${option}` as never) }}
                </option>
              </select>
            </label>
            <button
              type="submit"
              class="button button--primary"
              :disabled="organization.busy.value"
            >
              {{ t('organization.sendInvite') }}
            </button>
          </form>
          <p v-else class="hint warn">{{ t('organization.noSeats') }}</p>

          <p v-if="inviteSent" class="hint" role="status">
            {{ t('organization.inviteSent') }}
            <template v-if="inviteToken">
              {{ t('organization.inviteCodeShown') }}
              <code class="token">{{ inviteToken }}</code>
            </template>
          </p>
        </div>

        <div class="card stack stack--tight">
          <h2>{{ t('organization.workspaces') }}</h2>
          <ul v-if="overview.workspaces.length > 0" class="list">
            <li v-for="item in overview.workspaces" :key="item.id" class="list-item">
              <span class="list-item__title">{{ item.name }}</span>
              <span class="list-item__meta">
                {{ t('organization.people', { count: item.memberCount }) }}
              </span>
            </li>
          </ul>
          <p v-else class="hint">{{ t('organization.noWorkspaces') }}</p>
          <NuxtLink to="/team" class="button">{{ t('organization.openTeam') }}</NuxtLink>
        </div>

        <form
          v-if="organization.allows('organization.manage')"
          class="card stack stack--tight"
          @submit.prevent="rename"
        >
          <h2>{{ t('organization.settings') }}</h2>
          <label class="field">
            <span>{{ t('organization.name') }}</span>
            <input v-model="editedName" class="input" maxlength="255" required />
          </label>
          <button
            type="submit"
            class="button"
            :disabled="
              organization.busy.value ||
              !editedName.trim() ||
              editedName.trim() === organization.active.value.name
            "
          >
            {{ t('common.save') }}
          </button>
        </form>

        <div class="card stack stack--tight">
          <h2>{{ t('organization.auditTitle') }}</h2>
          <p class="hint">{{ t('organization.auditBody') }}</p>
          <ul class="list">
            <li v-for="event in events" :key="event.id" class="list-item">
              <span>
                <span class="list-item__title">{{ describeAction(event.action) }}</span>
                <br />
                <span class="list-item__meta">
                  {{ event.actorEmail ?? t('workspace.unknownActor') }}
                </span>
              </span>
              <time class="list-item__meta" :datetime="event.createdAt">
                {{ formatDateTime(event.createdAt) }}
              </time>
            </li>
          </ul>
          <p v-if="events.length === 0" class="hint">{{ t('workspace.auditEmpty') }}</p>
          <button v-if="moreEvents" type="button" class="button" @click="loadOlder">
            {{ t('organization.showOlder') }}
          </button>
        </div>
      </template>

      <form class="card stack stack--tight" @submit.prevent="create">
        <h2>{{ t('organization.createTitle') }}</h2>
        <p class="hint">{{ t('organization.createBody') }}</p>
        <label class="field">
          <span>{{ t('organization.name') }}</span>
          <input v-model="newName" class="input" maxlength="255" required />
        </label>
        <button
          type="submit"
          class="button"
          :class="{ 'button--primary': !organization.active.value }"
          :disabled="organization.busy.value || !newName.trim()"
        >
          {{ t('organization.create') }}
        </button>
      </form>

      <form class="card stack stack--tight" @submit.prevent="join">
        <h2>{{ t('organization.joinTitle') }}</h2>
        <label class="field">
          <span>{{ t('workspace.inviteCode') }}</span>
          <input
            v-model="joinToken"
            class="input"
            autocomplete="off"
            spellcheck="false"
            minlength="32"
            required
          />
        </label>
        <button type="submit" class="button" :disabled="organization.busy.value">
          {{ t('organization.join') }}
        </button>
      </form>
    </template>
  </section>
</template>

<style scoped>
.token {
  display: block;
  margin-top: var(--space-2);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  word-break: break-all;
  font-size: 0.8125rem;
}

.input--compact {
  width: auto;
}
</style>
