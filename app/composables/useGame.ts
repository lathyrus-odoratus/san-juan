import { onMounted, onUnmounted, ref } from 'vue'
import type { Ref } from 'vue'
import type { ServerError } from '~~/types/events'
import type { GameLogEntry, GameResult, GameView, Role } from '~~/types/game'
import { reconnectSocket, watchSocketConnection } from '~~/app/utils/socketConnection'

export type GameLoadError = 'AUTH_ERROR' | 'GAME_ACCESS_DENIED' | 'GAME_NOT_FOUND' | 'UNKNOWN'

export interface UseGameReturn {
  snapshot: Ref<GameView | null>
  log: Ref<GameLogEntry[]>
  result: Ref<GameResult | null>
  loadError: Ref<GameLoadError | null>
  actionError: Ref<string | null>
  isLoading: Ref<boolean>
  /** True once the socket has been down long enough to show the disconnect overlay. */
  isDisconnected: Ref<boolean>
  reload: () => Promise<void>
  /** Tries to connect again right away. */
  reconnect: () => void
  selectRole: (role: Role) => void
  skipAction: () => void
  build: (cardId: string, payment: string[]) => void
  produce: (buildingIds: string[]) => void
  trade: (buildingIds: string[]) => void
  council: (keptCardIds: string[], discardedCardIds: string[]) => void
  discard: (cardIds: string[]) => void
}

const ACTION_ERROR_MESSAGES: Record<string, string> = {
  ILLEGAL_ACTION: '現在不能這樣做，可能還沒輪到你，或選擇不符合規則。',
  AUTH_ERROR: '登入已失效，請重新登入。',
  GAME_ACCESS_DENIED: '你不在這局遊戲中。',
  GAME_NOT_FOUND: '找不到這局遊戲，伺服器可能重新啟動過。'
}

const OFFLINE_ACTION_MESSAGE = '連線中斷，這個動作沒有送出。重新連線後請再試一次。'

/**
 * Server-authoritative game state: one REST load on entry (and on reconnect),
 * then every change arrives as a `server:game_state_updated` event, cut down to what this player may see.
 */
export function useGame(gameId: Ref<string>): UseGameReturn {
  const snapshot = ref<GameView | null>(null)
  const log = ref<GameLogEntry[]>([])
  const result = ref<GameResult | null>(null)
  const loadError = ref<GameLoadError | null>(null)
  const actionError = ref<string | null>(null)
  const isLoading = ref(true)
  const isDisconnected = ref(false)
  const { $gameSocket } = useNuxtApp()
  let stopWatchingConnection: (() => void) | null = null

  async function reload(): Promise<void> {
    try {
      const state = await $fetch<GameView>(`/api/games/${gameId.value}/state`)
      applySnapshot(state)
      loadError.value = null
      // Not while connecting: a second CONNECT packet makes the server close the connection.
      if (!$gameSocket.active) {
        $gameSocket.connect()
      }
      $gameSocket.emit('client:join_room', { roomId: state.roomId })
    }
    catch (error) {
      loadError.value = toLoadError(error)
    }
    finally {
      isLoading.value = false
    }
  }

  function applySnapshot(state: GameView): void {
    snapshot.value = state
    actionError.value = null
    void refreshLog()
    if (state.phase === 'GAME_END') {
      void refreshResult()
    }
  }

  async function refreshLog(): Promise<void> {
    try {
      log.value = await $fetch<GameLogEntry[]>(`/api/games/${gameId.value}/log`)
    }
    catch {
      // The log is informational; keep the last copy if it fails.
    }
  }

  async function refreshResult(): Promise<void> {
    try {
      result.value = await $fetch<GameResult>(`/api/games/${gameId.value}/result`)
    }
    catch {
      result.value = null
    }
  }

  function onGameStateUpdated(state: GameView): void {
    if (state.gameId === gameId.value) {
      applySnapshot(state)
    }
  }

  function onServerError(error: ServerError): void {
    actionError.value = ACTION_ERROR_MESSAGES[error.code] ?? error.message
  }

  function onReconnect(): void {
    // Broadcasts sent while disconnected are lost, so fetch the current state again.
    if (snapshot.value) {
      void reload()
    }
  }

  onMounted(() => {
    $gameSocket.on('server:game_state_updated', onGameStateUpdated)
    $gameSocket.on('server:error', onServerError)
    $gameSocket.on('connect', onReconnect)
    stopWatchingConnection = watchSocketConnection($gameSocket, (disconnected) => {
      isDisconnected.value = disconnected
    })
    void reload()
  })

  onUnmounted(() => {
    $gameSocket.off('server:game_state_updated', onGameStateUpdated)
    $gameSocket.off('server:error', onServerError)
    $gameSocket.off('connect', onReconnect)
    stopWatchingConnection?.()
  })

  /**
   * The socket to send an action on, or null while disconnected: socket.io would otherwise
   * queue the action and send it after reconnecting, when the game may have moved on.
   */
  function send(): typeof $gameSocket | null {
    if (!$gameSocket.connected) {
      actionError.value = OFFLINE_ACTION_MESSAGE
      return null
    }

    actionError.value = null
    return $gameSocket
  }

  return {
    snapshot,
    log,
    result,
    loadError,
    actionError,
    isLoading,
    isDisconnected,
    reload,
    reconnect: () => reconnectSocket($gameSocket),
    selectRole: (role) => { send()?.emit('client:select_role', { gameId: gameId.value, role }) },
    skipAction: () => { send()?.emit('client:skip_action', { gameId: gameId.value }) },
    build: (cardId, payment) => { send()?.emit('client:build', { gameId: gameId.value, cardId, payment }) },
    produce: (buildingIds) => { send()?.emit('client:produce', { gameId: gameId.value, buildingIds }) },
    trade: (buildingIds) => { send()?.emit('client:trade', { gameId: gameId.value, buildingIds }) },
    council: (keptCardIds, discardedCardIds) => { send()?.emit('client:councillor_select', { gameId: gameId.value, keptCardIds, discardedCardIds }) },
    discard: (cardIds) => { send()?.emit('client:discard', { gameId: gameId.value, cardIds }) }
  }
}

function toLoadError(error: unknown): GameLoadError {
  const statusMessage = typeof error === 'object' && error !== null && 'statusMessage' in error
    ? (error as { statusMessage?: string }).statusMessage
    : undefined
  const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
    ? (error as { statusCode?: number }).statusCode
    : undefined

  if (statusCode === 401 || statusMessage === 'AUTH_ERROR') return 'AUTH_ERROR'
  if (statusMessage === 'GAME_ACCESS_DENIED') return 'GAME_ACCESS_DENIED'
  if (statusCode === 404 || statusMessage === 'GAME_NOT_FOUND') return 'GAME_NOT_FOUND'
  return 'UNKNOWN'
}
