import type { Ref } from 'vue'
import type { ChatMessage, ServerError } from '~~/types/events'
import type { Room, RoomVisibility } from '~~/types/room'

export interface RoomSocketClient {
  /** Connected or still connecting; connecting again would send a second CONNECT packet. */
  active: boolean
  connect: () => void
  emit: (event: 'client:join_room' | 'client:leave_room', payload: { roomId: string }) => void
}

export interface UseRoomReturn {
  rooms: Ref<Room[]>
  myRooms: Ref<Room[]>
  currentRoom: Ref<Room | null>
  chatMessages: Ref<ChatMessage[]>
  socketErrors: Ref<ServerError[]>
  fetchRooms: () => Promise<Room[]>
  fetchMyRooms: () => Promise<Room[]>
  getRoom: (roomId: string) => Promise<Room>
  createRoom: (visibility: RoomVisibility) => Promise<Room>
  joinRoom: (roomCode: string) => Promise<Room>
  leaveRoom: () => Promise<void>
  setReady: (isReady?: boolean) => Promise<Room>
  kickPlayer: (playerId: string) => Promise<Room>
  startRoom: () => Promise<Room>
  sendMessage: (content: string) => void
}

export function joinSocketRoom(socket: RoomSocketClient, roomId: string): void {
  // A second connect() while the first is still under way sends another CONNECT packet;
  // if the first has finished by then, the server closes the whole connection.
  if (!socket.active) {
    socket.connect()
  }
  socket.emit('client:join_room', { roomId })
}

/**
 * The public room list after a room arrives. A private room the player opens must not show
 * up in it, where anyone looking at the lobby list would see its code.
 *
 * @param rooms The public room list.
 * @param room The room that just arrived.
 * @returns The list with `room` first if it is public, and without it otherwise.
 */
export function upsertPublicRoom(rooms: Room[], room: Room): Room[] {
  const others = rooms.filter(existingRoom => existingRoom.roomId !== room.roomId)
  return room.visibility === 'public' ? [room, ...others] : others
}

/**
 * The current room after a room arrives. Entering a room (create, join, opening its page)
 * always switches to it, so a room left behind earlier, such as a game the player walked
 * away from, cannot stay current. A broadcast only refreshes the room already open.
 *
 * @param current The room currently open, if any.
 * @param incoming The room that just arrived.
 * @param isEntering Whether the player is entering `incoming`.
 * @returns The room that should be current.
 */
export function nextCurrentRoom(current: Room | null, incoming: Room, isEntering: boolean): Room | null {
  if (isEntering || current === null || current.roomId === incoming.roomId) {
    return incoming
  }
  return current
}

/**
 * Whether an error means the player no longer has a seat in the open room, e.g. they were
 * kicked while offline and never heard the notice.
 *
 * @param current The room currently open, if any.
 * @param error The error the server sent.
 * @returns True only when access to that same room was denied.
 */
export function hasLostSeat(current: Room | null, error: ServerError): boolean {
  return error.code === 'ROOM_ACCESS_DENIED' && current !== null && current.roomId === error.roomId
}

export function joinCurrentSocketRoom(socket: RoomSocketClient, room: Room | null): void {
  if (room) {
    joinSocketRoom(socket, room.roomId)
  }
}

export interface RoomState {
  /** Public rooms only, as GET /api/rooms lists them. */
  rooms: Ref<Room[]>
  /** Rooms the signed-in player can return to, private ones included. */
  myRooms: Ref<Room[]>
  currentRoom: Ref<Room | null>
  chatMessages: Ref<ChatMessage[]>
  socketErrors: Ref<ServerError[]>
}

/** The shared room state, also reset from outside useRoom when the signed-in player changes. */
export function useRoomState(): RoomState {
  return {
    rooms: useState<Room[]>('sj-room-list', () => []),
    myRooms: useState<Room[]>('sj-my-room-list', () => []),
    currentRoom: useState<Room | null>('sj-current-room', () => null),
    chatMessages: useState<ChatMessage[]>('sj-room-chat-messages', () => []),
    socketErrors: useState<ServerError[]>('sj-room-socket-errors', () => [])
  }
}

/** Forget the room lists, current room, chat and errors, which belong to the player who was signed in. */
export function resetRoomState(state: RoomState): void {
  state.rooms.value = []
  state.myRooms.value = []
  state.currentRoom.value = null
  state.chatMessages.value = []
  state.socketErrors.value = []
}

/**
 * Room / lobby composable (REST + Socket.io live updates).
 */
export function useRoom(): UseRoomReturn {
  const { rooms, myRooms, currentRoom, chatMessages, socketErrors } = useRoomState()
  const { player } = useAuth()
  // SSR 時 $fetch 不會帶上瀏覽器 cookie，內部 API 會被判為未登入
  const requestFetch = useRequestFetch()

  function upsertRoom(room: Room, isEntering = false): void {
    rooms.value = upsertPublicRoom(rooms.value, room)
    currentRoom.value = nextCurrentRoom(currentRoom.value, room, isEntering)
  }

  function connectSocketRoom(roomId: string): void {
    if (!import.meta.client) {
      return
    }

    const { $gameSocket } = useNuxtApp()
    joinSocketRoom($gameSocket, roomId)
  }

  function connectCurrentSocketRoom(): void {
    const { $gameSocket } = useNuxtApp()
    joinCurrentSocketRoom($gameSocket, currentRoom.value)
  }

  if (import.meta.client) {
    const isSocketBound = useState('sj-room-socket-bound', () => false)

    if (!isSocketBound.value) {
      const { $gameSocket } = useNuxtApp()
      isSocketBound.value = true

      $gameSocket.on('server:room_joined', (room) => {
        upsertRoom(room)
      })

      $gameSocket.on('server:room_updated', (room) => {
        upsertRoom(room)
      })

      $gameSocket.on('server:player_kicked', (payload) => {
        if (payload.playerId === player.value?.playerId) {
          currentRoom.value = null
        }
      })

      $gameSocket.on('server:room_closed', (payload) => {
        rooms.value = rooms.value.filter(room => room.roomId !== payload.roomId)
        if (currentRoom.value?.roomId === payload.roomId) {
          currentRoom.value = null
        }
      })

      $gameSocket.on('server:chat_message', (message) => {
        chatMessages.value = [...chatMessages.value, message]
      })

      $gameSocket.on('server:error', (error) => {
        socketErrors.value = [...socketErrors.value, error]
        if (hasLostSeat(currentRoom.value, error)) {
          currentRoom.value = null
        }
      })

      $gameSocket.on('connect', () => {
        connectCurrentSocketRoom()
      })
    }

    watch(
      () => currentRoom.value?.roomId,
      (roomId, previousRoomId) => {
        const { $gameSocket } = useNuxtApp()

        if (previousRoomId) {
          $gameSocket.emit('client:leave_room', { roomId: previousRoomId })
        }

        if (roomId !== previousRoomId) {
          // 聊天訊息與 socket 錯誤都以房間為單位，換房時清空
          chatMessages.value = []
          socketErrors.value = []
        }

        if (roomId) {
          connectSocketRoom(roomId)
        }
      },
      { immediate: true }
    )

    isSocketBound.value = true
  }

  // 房間列表
  async function fetchRooms(): Promise<Room[]> {
    rooms.value = await requestFetch<Room[]>('/api/rooms')
    return rooms.value
  }

  // Rooms the player can return to, private ones included; kept apart from the public list.
  async function fetchMyRooms(): Promise<Room[]> {
    myRooms.value = await requestFetch<Room[]>('/api/rooms/mine')
    return myRooms.value
  }

  //個別房間
  async function getRoom(roomId: string): Promise<Room> {
    const room = await requestFetch<Room>(`/api/rooms/${roomId}`)
    upsertRoom(room, true)
    connectSocketRoom(room.roomId)
    return room
  }

  async function createRoom(visibility: RoomVisibility): Promise<Room> {
    const room = await requestFetch<Room>('/api/rooms', {
      method: 'POST',
      body: { visibility }
    })
    upsertRoom(room, true)
    connectSocketRoom(room.roomId)
    return room
  }

  async function joinRoom(roomCode: string): Promise<Room> {
    const room = await requestFetch<Room>(`/api/rooms/${encodeURIComponent(roomCode)}/join`, { method: 'POST' })
    upsertRoom(room, true)
    connectSocketRoom(room.roomId)
    return room
  }

  async function leaveRoom(): Promise<void> {
    const roomId = currentRoom.value?.roomId
    if (!roomId) {
      return
    }

    const room = await requestFetch<Room>(`/api/rooms/${roomId}/leave`, { method: 'POST' })
    rooms.value = rooms.value.filter(existingRoom => existingRoom.roomId !== room.roomId)
    currentRoom.value = null
  }

  async function setReady(isReady?: boolean): Promise<Room> {
    const roomId = currentRoom.value?.roomId
    if (!roomId) {
      throw new Error('setReady requires currentRoom')
    }

    const room = await requestFetch<Room>(`/api/rooms/${roomId}/ready`, {
      method: 'PUT',
      body: { isReady }
    })
    upsertRoom(room)
    return room
  }

  async function kickPlayer(playerId: string): Promise<Room> {
    const roomId = currentRoom.value?.roomId
    if (!roomId) {
      throw new Error('kickPlayer requires currentRoom')
    }

    const room = await requestFetch<Room>(`/api/rooms/${roomId}/kick/${playerId}`, { method: 'POST' })
    upsertRoom(room)
    return room
  }

  async function startRoom(): Promise<Room> {
    const roomId = currentRoom.value?.roomId
    if (!roomId) {
      throw new Error('startRoom requires currentRoom')
    }

    const room = await requestFetch<Room>(`/api/rooms/${roomId}/start`, { method: 'POST' })
    upsertRoom(room)
    return room
  }

  function sendMessage(content: string): void {
    const roomId = currentRoom.value?.roomId
    if (!roomId || !import.meta.client) {
      return
    }

    const { $gameSocket } = useNuxtApp()
    if (!$gameSocket.active) {
      $gameSocket.connect()
    }

    $gameSocket.emit('client:send_message', { roomId, content })
  }

  return {
    rooms,
    myRooms,
    currentRoom,
    chatMessages,
    socketErrors,
    fetchRooms,
    fetchMyRooms,
    getRoom,
    createRoom,
    joinRoom,
    leaveRoom,
    setReady,
    kickPlayer,
    startRoom,
    sendMessage
  }
}
