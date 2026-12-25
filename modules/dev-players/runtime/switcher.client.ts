import { createApp, h, shallowRef, watch } from 'vue'
import { defineNuxtPlugin, useRouter } from '#imports'
import { getActingPlayerId } from '~~/app/utils/gameView'
import type { GameView } from '~~/types/game'
import DevPlayerSwitcher from './DevPlayerSwitcher.vue'
import { getDevPlayerNumberByHost, getDevPlayerNumberById } from './devPlayers'

/** Mounts the switcher as its own Vue app next to the real one, so no page has to know about it. */
export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  const game = shallowRef<GameView | null>(null)

  function getOpenGameId(): string | null {
    return /^\/game\/([^/]+)/.exec(router.currentRoute.value.path)?.[1] ?? null
  }

  function showGame(state: GameView): void {
    // A slow first load must not replace a newer broadcast.
    const isOlder = game.value?.gameId === state.gameId && game.value.updatedAt > state.updatedAt
    if (state.gameId === getOpenGameId() && !isOlder) {
      game.value = state
    }
  }

  async function loadGame(): Promise<void> {
    const gameId = getOpenGameId()
    if (!gameId) {
      return
    }
    try {
      showGame(await $fetch<GameView>(`/api/games/${gameId}/state`))
    }
    catch {
      // Not in this game, or it is gone: the page itself tells the player.
    }
  }

  nuxtApp.hook('app:mounted', () => {
    watch(getOpenGameId, () => {
      game.value = null
      void loadGame()
    }, { immediate: true })
    nuxtApp.$gameSocket.on('server:game_state_updated', showGame)
    nuxtApp.$gameSocket.on('connect', () => void loadGame())

    const container = document.createElement('div')
    document.body.append(container)
    createApp({
      render: () => h(DevPlayerSwitcher, {
        currentNumber: getDevPlayerNumberByHost(window.location.host),
        actingNumber: game.value ? getDevPlayerNumberById(getActingPlayerId(game.value)) : null,
        path: router.currentRoute.value.fullPath,
        port: window.location.port
      })
    }).mount(container)
  })
})
