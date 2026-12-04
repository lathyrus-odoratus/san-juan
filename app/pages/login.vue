<script setup lang="ts">
import type { AuthFormField, ButtonProps, FormSubmitEvent } from '@nuxt/ui'
import type { PlayerProfile } from '~~/types/player'
import { useAuth } from '../composables/useAuth'

const { login, player } = useAuth()
const loginError = ref('')

const providers: ButtonProps[] = [
  {
    label: 'Discord 登入',
    color: 'primary',
    variant: 'solid',
    onClick: () => login()
  }
]

const fields = ref<AuthFormField[]>([
  {
    name: 'nickname',
    type: 'text',
    label: '暱稱',
    placeholder: '輸入暱稱',
    required: true
  },
])

async function submitNickname(event: FormSubmitEvent<{ nickname: string }>): Promise<void> {
  loginError.value = ''

  try {
    player.value = await $fetch<PlayerProfile>('/api/auth/guest/login', {
      method: 'POST',
      body: { nickname: event.data.nickname }
    })
  }
  catch (error) {
    const status = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined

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
</script>

<template>
  <main class="py-6">
    <UPageCard>
      <UAuthForm
        title="登入聖胡安"
        :providers="providers"
        :fields="fields"
        :submit="{ label: '以暱稱遊玩', color: 'primary' }"
        @submit="submitNickname"
      >
        <template #validation>
          <UAlert v-if="loginError" color="error" :title="loginError" role="alert" />
        </template>
      </UAuthForm>
    </UPageCard>
  </main>
</template>
