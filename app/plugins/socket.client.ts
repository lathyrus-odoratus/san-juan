import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from '~~/types/events'
import type { PlayerProfile } from '~~/types/player'
import { resetRoomState, useRoomState } from '~~/app/composables/useRoom'
import { resetSocketOnPlayerChange } from '~~/app/utils/socketIdentity'

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export default defineNuxtPlugin(() => {
  const gameSocket: GameSocket = io('/game', {
    autoConnect: false,
    path: '/socket.io',
    // Server 端只開 polling：dev 的 WebSocket upgrade 會被 Vite HMR 攔走
    transports: ['polling']
  })

  // Same state key as useAuth: the socket must follow whoever is signed in.
  const player = useState<PlayerProfile | null>('sj-auth-player', () => null)
  const roomState = useRoomState()
  resetSocketOnPlayerChange(() => player.value, gameSocket, () => resetRoomState(roomState))

  return {
    provide: {
      gameSocket
    }
  }
})

declare module '#app' {
  interface NuxtApp {
    $gameSocket: GameSocket
  }
}

declare module 'vue' {
  interface ComponentCustomProperties {
    $gameSocket: GameSocket
  }
}
