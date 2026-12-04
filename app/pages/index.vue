<script setup lang="ts">
// Landing page — entry point; the lobby needs a session, so guests are sent to log in first.
const { isLoggedIn, player } = useAuth()
</script>

<template>
  <section class="py-12 space-y-6">
    <div class="space-y-2">
      <h1 class="font-semibold text-highlighted">聖胡安 San Juan Online</h1>
      <p class="text-toned">4 人線上對戰：選職業、蓋建築、比分數。</p>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <template v-if="isLoggedIn">
        <UButton to="/lobby" size="xl" icon="i-lucide-door-open" label="進入大廳" />
        <span class="text-sm text-muted">以 {{ player?.username }} 的身分遊玩</span>
      </template>
      <template v-else>
        <UButton to="/login" size="xl" icon="i-lucide-log-in" label="登入後進入大廳" />
        <span class="text-sm text-muted">可以用 Discord 或暱稱登入</span>
      </template>
    </div>
  </section>
</template>
