<script setup lang="ts">
import type { AuthFormField, ButtonProps, FormSubmitEvent } from '@nuxt/ui'
import type { LastLoginSummary, PlayerProfile } from '~~/types/player'
import { useAuth } from '../composables/useAuth'

const { login, player } = useAuth()
const loginError = ref('')
const isResuming = ref(false)

// How this browser last signed in; the server keeps the playerId to itself.
const { data: lastLoginData } = await useFetch<{ lastLogin: LastLoginSummary | null }>('/api/auth/last-login')
const lastLogin = computed(() => lastLoginData.value?.lastLogin ?? null)
const lastGuestName = computed(() => lastLogin.value?.provider === 'guest' ? lastLogin.value.username : null)

const discordButton = computed<ButtonProps>(() => ({
  label: lastLogin.value?.provider === 'discord' ? 'Discord 登入（上次使用）' : 'Discord 登入',
  color: 'primary',
  // When a nickname can be resumed, that button leads and Discord steps back.
  variant: lastGuestName.value ? 'outline' : 'solid',
  block: true,
  onClick: () => login()
}))

const fields = ref<AuthFormField[]>([
  {
    name: 'nickname',
    type: 'text',
    label: '暱稱',
    placeholder: '輸入暱稱',
    required: true
  },
])

function getStatusCode(error: unknown): unknown {
  return error instanceof Error && 'statusCode' in error ? error.statusCode : undefined
}

async function submitNickname(event: FormSubmitEvent<{ nickname: string }>): Promise<void> {
  loginError.value = ''

  try {
    player.value = await $fetch<PlayerProfile>('/api/auth/guest/login', {
      method: 'POST',
      body: { nickname: event.data.nickname }
    })
  }
  catch (error) {
    const status = getStatusCode(error)

    if (status === 400) {
      loginError.value = '請輸入 1 到 20 個字元的暱稱。'
    }
    else if (status === 409) {
      loginError.value = '你已使用 Discord 登入，請先登出再以暱稱遊玩。'
    }
    else {
      loginError.value = '暱稱登入失敗，請稍後再試。'
    }
    return
  }

  await navigateTo('/lobby')
}

async function resumeLastGuest(): Promise<void> {
  if (isResuming.value) return
  loginError.value = ''
  isResuming.value = true

  try {
    player.value = await $fetch<PlayerProfile>('/api/auth/guest/resume', { method: 'POST' })
  }
  catch (error) {
    const status = getStatusCode(error)

    if (status === 409) {
      loginError.value = '你已使用 Discord 登入，請先登出再以暱稱遊玩。'
    }
    else if (status === 404) {
      loginError.value = '找不到上次的暱稱紀錄，請重新輸入暱稱。'
      lastLoginData.value = { lastLogin: null }
    }
    else {
      loginError.value = '登入失敗，請稍後再試。'
    }
    isResuming.value = false
    return
  }

  await navigateTo('/lobby')
}

async function forgetLastGuest(): Promise<void> {
  loginError.value = ''

  try {
    await $fetch('/api/auth/last-login', { method: 'DELETE' })
    lastLoginData.value = { lastLogin: null }
  }
  catch {
    loginError.value = '清除失敗，請稍後再試。'
  }
}
</script>

<template>
  <main class="py-6">
    <UPageCard>
      <UAuthForm
        title="登入聖胡安"
        :providers="[discordButton]"
        :fields="fields"
        :submit="{ label: '以暱稱遊玩', color: 'primary' }"
        @submit="submitNickname"
      >
        <!-- The prop above keeps the "or" separator; this slot adds the resume option before Discord. -->
        <template #providers>
          <template v-if="lastGuestName">
            <UButton
              block
              color="primary"
              :label="`以「${lastGuestName}」繼續`"
              :loading="isResuming"
              @click="resumeLastGuest"
            />
            <UButton
              block
              variant="link"
              color="neutral"
              size="sm"
              label="不是我，清除這個暱稱"
              :disabled="isResuming"
              @click="forgetLastGuest"
            />
          </template>
          <UButton v-bind="discordButton" />
        </template>
        <template #validation>
          <UAlert v-if="loginError" color="error" :title="loginError" role="alert" />
        </template>
      </UAuthForm>
    </UPageCard>
  </main>
</template>
