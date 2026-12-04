<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'
import type { AuthFormField } from '@nuxt/ui'

// Login page — Discord OAuth2 entry point.
import { useAuth } from '../composables/useAuth';

const {login } = useAuth();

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

</script>

<template>
  <main>
    <!-- <h1>Login</h1>
    <button class="btn" @click="login()">Discord 登入</button> -->

    <UPageCard>
      <UAuthForm title="登入聖胡安" :providers="providers" :fields="fields" :submit="{ label: '以暱稱遊玩', color: 'primary' }"/>
    </UPageCard>
  </main>
</template>
