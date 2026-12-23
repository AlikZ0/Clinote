<script setup lang="ts">
/**
 * The way into a demonstration (docs/demo.md).
 *
 * Exists only in a build made with `NUXT_PUBLIC_DEMO`. A clinic's own copy of
 * Clinote never offers to put invented patients next to real ones.
 */
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@clinote/config'
import { clearDemoDevice, loadDemoData } from '~/services/demoData'
import { paintDemoImage } from '~/utils/demoImages'

const { t, locale } = useI18n()
const { ready, counts } = useLocalDatabase()
const { isAuthenticated, logout } = useAuth()

const loading = ref(false)
const errorMessage = ref<string | null>(null)

async function load(): Promise<void> {
  loading.value = true
  errorMessage.value = null
  try {
    await loadDemoData(await useServices(), locale.value, { paint: paintDemoImage })
    // Every card on this page has read an empty database already.
    window.location.reload()
  } catch (error) {
    errorMessage.value = describeError(error)
    loading.value = false
  }
}

const confirmingReset = ref(false)

async function startOver(): Promise<void> {
  loading.value = true
  await logout()
  await clearDemoDevice()
  window.location.reload()
}
</script>

<template>
  <div v-if="ready" class="card stack stack--tight">
    <div class="row">
      <h2>{{ t('demo.title') }}</h2>
      <span class="badge badge--warn">{{ t('demo.badge') }}</span>
    </div>

    <template v-if="counts.clients === 0">
      <p class="hint">{{ t('demo.description') }}</p>
      <button type="button" class="button button--primary" :disabled="loading" @click="load">
        {{ loading ? t('demo.loading') : t('demo.load') }}
      </button>
    </template>
    <p v-if="errorMessage" class="alert" role="alert">{{ errorMessage }}</p>

    <template v-if="!isAuthenticated">
      <h3>{{ t('demo.accounts') }}</h3>
      <dl class="details">
        <template v-for="account in DEMO_ACCOUNTS" :key="account.email">
          <dt>{{ account.role === 'owner' ? t('demo.owner') : t('demo.doctor') }}</dt>
          <dd>{{ account.email }}</dd>
        </template>
        <dt>{{ t('demo.password') }}</dt>
        <dd>{{ DEMO_PASSWORD }}</dd>
      </dl>
      <NuxtLink to="/auth/login" class="button">{{ t('common.signIn') }}</NuxtLink>
    </template>

    <template v-if="counts.clients > 0 || isAuthenticated">
      <template v-if="confirmingReset">
        <p class="hint warn">{{ t('demo.resetWarning') }}</p>
        <div class="row wrap">
          <button type="button" class="button" @click="confirmingReset = false">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="button button--danger"
            :disabled="loading"
            @click="startOver"
          >
            {{ t('demo.resetYes') }}
          </button>
        </div>
      </template>
      <button v-else type="button" class="button" @click="confirmingReset = true">
        {{ t('demo.reset') }}
      </button>
    </template>
  </div>
</template>
