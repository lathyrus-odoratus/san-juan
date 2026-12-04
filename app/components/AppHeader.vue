<script setup lang="ts">
const { isLoggedIn, player, logout } = useAuth();
const route = useRoute();
// Pages that force a color mode (the game table) hide the switch, since it would do nothing there.
const canSwitchColorMode = computed(() => !route.meta.colorMode);
</script>

<template>
  <!-- Full-width bar with its own surface so the header reads apart from the page content. -->
  <header class="app-header border-b border-default bg-elevated">
    <div class="container flex justify-between items-center py-2">
      <!-- Brand area: always links back to the home page. -->
      <NuxtLink to="/" class="app-header__brand text-2xl font-semibold text-highlighted" aria-label="聖胡安，回首頁">聖胡安</NuxtLink>
      <nav class="flex gap-2 justify-between items-center">
        <p v-if="isLoggedIn" class="text-toned">歡迎 {{ player?.username }}</p>
        <button v-if="isLoggedIn" class="btn" @click="logout()">登出</button>
        <NuxtLink v-if="!isLoggedIn" to="/login" class="btn">登入</NuxtLink>
        <UColorModeButton v-if="canSwitchColorMode" />
      </nav>
    </div>
  </header>
</template>

<style scoped>
.app-header__brand {
  border-radius: 4px;
  transition: opacity 0.15s ease;
}

.app-header__brand:hover {
  opacity: 0.75;
}

.app-header__brand:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
</style>
