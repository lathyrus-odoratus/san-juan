<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { Room } from '~~/types/room'
import { DEV_PLAYER_NUMBERS, getDevPlayer, getDevPlayerUrl, type DevPlayerNumber } from './devPlayers'

// Floating corner control for development: switch between the dev players or start a game.
const props = defineProps<{
  /** The dev player this page belongs to; null for the developer's own sign-in. */
  currentNumber: DevPlayerNumber | null
  /** The dev player the open game is waiting for, if any. */
  actingNumber: DevPlayerNumber | null
  path: string
  port: string
}>()

const root = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const isStarting = ref(false)
const errorMessage = ref('')

const options = computed(() => [...DEV_PLAYER_NUMBERS, null].map(number => ({
  key: number ?? 'self',
  label: number === null ? '本人' : getDevPlayer(number).username,
  href: getDevPlayerUrl(number, props.path, props.port),
  isCurrent: number === props.currentNumber,
  isActing: number !== null && number === props.actingNumber
})))
const currentLabel = computed(() => props.currentNumber ?? '本人')
const waitingForNumber = computed(() => props.actingNumber === props.currentNumber ? null : props.actingNumber)
const toggleLabel = computed(() => {
  const waiting = waitingForNumber.value ? `，輪到玩家 ${waitingForNumber.value}` : ''
  return `切換測試玩家，目前是${props.currentNumber ? `玩家 ${props.currentNumber}` : '本人'}${waiting}`
})

async function startGame(): Promise<void> {
  isStarting.value = true
  errorMessage.value = ''
  try {
    const room = await $fetch<Room>('/api/dev/games', { method: 'POST' })
    window.location.href = getDevPlayerUrl(1, `/game/${room.gameId}`, props.port)
  }
  catch {
    errorMessage.value = '開局失敗，請看 dev server 的訊息。'
    isStarting.value = false
  }
}

function closeOnOutsideClick(event: PointerEvent): void {
  if (event.target instanceof Node && !root.value?.contains(event.target)) {
    isOpen.value = false
  }
}

onMounted(() => document.addEventListener('pointerdown', closeOnOutsideClick))
onUnmounted(() => document.removeEventListener('pointerdown', closeOnOutsideClick))
</script>

<template>
  <div ref="root" class="dev-player-switcher" @keydown.esc="isOpen = false">
    <nav v-if="isOpen" id="dev-player-switcher-panel" class="dev-player-switcher__panel" aria-label="測試玩家">
      <a
        v-for="option in options"
        :key="option.key"
        :href="option.href"
        :aria-current="option.isCurrent ? 'true' : undefined"
        @click="isOpen = false"
      >
        <span>{{ option.label }}</span>
        <span v-if="option.isActing" class="dev-player-switcher__acting">行動中</span>
      </a>
      <button type="button" :disabled="isStarting" @click="startGame">
        開新的四人局
      </button>
      <p v-if="errorMessage" role="alert">
        {{ errorMessage }}
      </p>
    </nav>

    <button
      class="dev-player-switcher__toggle"
      type="button"
      :aria-label="toggleLabel"
      :aria-expanded="isOpen"
      aria-controls="dev-player-switcher-panel"
      @click="isOpen = !isOpen"
    >
      {{ currentLabel }}<template v-if="waitingForNumber"> → {{ waitingForNumber }}</template>
    </button>
  </div>
</template>

<style scoped>
/* Out of the page flow and above every modal, which is open whenever it is the player's turn. */
.dev-player-switcher {
  position: fixed;
  bottom: 18px;
  left: 18px;
  z-index: 1000;
  color: #ffffff;
  font: 600 14px/1.4 system-ui, sans-serif;
}

.dev-player-switcher__toggle {
  min-width: 40px;
  height: 40px;
  border: 2px solid #ffffff;
  border-radius: 20px;
  padding: 0 10px;
  background: #5b21b6;
  box-shadow: 0 2px 8px rgb(0 0 0 / 35%);
  cursor: pointer;
}

.dev-player-switcher__panel {
  position: absolute;
  bottom: 48px;
  left: 0;
  display: grid;
  width: 176px;
  gap: 4px;
  border-radius: 8px;
  padding: 8px;
  background: #2e1065;
  box-shadow: 0 8px 24px rgb(0 0 0 / 40%);
}

.dev-player-switcher__panel a,
.dev-player-switcher__panel button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-radius: 6px;
  padding: 8px 10px;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
}

.dev-player-switcher__panel a:hover,
.dev-player-switcher__panel a[aria-current] {
  background: #5b21b6;
}

.dev-player-switcher__panel button {
  justify-content: center;
  border: 1px solid #a78bfa;
}

.dev-player-switcher__panel button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.dev-player-switcher__panel p {
  margin: 4px;
  color: #fecaca;
}

.dev-player-switcher__acting {
  border-radius: 4px;
  padding: 1px 6px;
  background: #fde047;
  color: #1c1917;
  font-size: 12px;
}

.dev-player-switcher a:focus-visible,
.dev-player-switcher button:focus-visible {
  outline: 2px solid #fde047;
  outline-offset: 2px;
}
</style>
