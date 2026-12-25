import type { DefaultEventsMap, Server, Socket } from 'socket.io'
import type { ChatMessage, ClientToServerEvents, ServerError, ServerToClientEvents } from '~~/types/events'
import type { GameAction, GameSnapshot, Role } from '~~/types/game'
import type { PlayerProfile } from '~~/types/player'
import { getAuthSessionFromRequest } from '~~/server/utils/authSession'
import { getRoom } from '~~/server/utils/roomStore'
import { emitChatMessage, onRoomSocketEvent } from '~~/server/utils/roomSocketEvents'
import type { Room } from '~~/types/room'
import { dispatchGameActionForPlayer } from '~~/server/utils/gameStore'
import { createGameView } from '~~/server/utils/playerView'

/** Kept on each connection, so every connection of one player can be found. */
export interface GameSocketData {
  playerId?: string
}

export type GameIoServer = Server<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, GameSocketData>
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, GameSocketData>

export interface GameSocketServer {
  close: () => void
}

export type JoinRoomResult =
  | { type: 'room_joined'; room: Room }
  | { type: 'error'; error: ServerError }

export type SendMessageResult =
  | { type: 'chat_message'; roomId: string; message: ChatMessage }
  | { type: 'error'; error: ServerError }

export type SelectRoleResult =
  | { type: 'role_selected'; gameId: string; playerId: string; role: Role; snapshot: GameSnapshot }
  | { type: 'error'; error: ServerError }

export type SkipActionResult =
  | { type: 'action_skipped'; gameId: string; playerId: string; snapshot: GameSnapshot }
  | { type: 'error'; error: ServerError }

export type GameActionResult =
  | { type: 'action_performed'; gameId: string; playerId: string; snapshot: GameSnapshot }
  | { type: 'error'; error: ServerError }

/**
 * Builds the action for the authenticated sender; the player id never comes from the client.
 */
export type GameActionFactory = (playerId: string) => GameAction

/** Whether the player has a seat in the room, which every room broadcast and chat message needs. */
export function resolveJoinRoom(player: PlayerProfile | null, roomId: string): JoinRoomResult {
  if (!player) {
    return {
      type: 'error',
      error: {
        code: 'AUTH_ERROR',
        message: 'Login is required to receive room updates.'
      }
    }
  }

  try {
    const room = getRoom(roomId)
    if (!room.players.some(roomPlayer => roomPlayer.playerId === player.playerId)) {
      return {
        type: 'error',
        error: {
          code: 'ROOM_ACCESS_DENIED',
          message: 'Only players seated in the room can do this.',
          roomId: room.roomId
        }
      }
    }

    return {
      type: 'room_joined',
      room
    }
  }
  catch {
    return {
      type: 'error',
      error: {
        code: 'ROOM_NOT_FOUND',
        message: 'Room does not exist or has been closed.'
      }
    }
  }
}

export function resolveSendMessage(
  sender: PlayerProfile | null,
  roomId: string,
  content: string
): SendMessageResult {
  if (!sender) {
    return {
      type: 'error',
      error: {
        code: 'AUTH_ERROR',
        message: 'Discord login is required to chat.'
      }
    }
  }

  const trimmedContent = content.trim()
  if (!trimmedContent) {
    return {
      type: 'error',
      error: {
        code: 'EMPTY_MESSAGE',
        message: 'Message content is required.'
      }
    }
  }

  const membership = resolveJoinRoom(sender, roomId)
  if (membership.type === 'error') {
    return membership
  }

  return {
    type: 'chat_message',
    roomId,
    message: {
      playerId: sender.playerId,
      username: sender.username,
      content: trimmedContent,
      sentAt: Date.now()
    }
  }
}

export function resolveGameAction(
  sender: PlayerProfile | null,
  gameId: string,
  createAction: GameActionFactory
): GameActionResult {
  if (!sender) {
    return {
      type: 'error',
      error: {
        code: 'AUTH_ERROR',
        message: 'Discord login is required to play.'
      }
    }
  }

  try {
    const snapshot = dispatchGameActionForPlayer(gameId, sender, createAction(sender.playerId))
    return {
      type: 'action_performed',
      gameId,
      playerId: sender.playerId,
      snapshot
    }
  }
  catch (error) {
    return {
      type: 'error',
      error: resolveGameActionError(error)
    }
  }
}

export function resolveSelectRole(
  sender: PlayerProfile | null,
  gameId: string,
  role: Role
): SelectRoleResult {
  const result = resolveGameAction(sender, gameId, playerId => ({ type: 'SELECT_ROLE', playerId, role }))
  if (result.type === 'error') {
    return result
  }

  let snapshot = result.snapshot
  // The Prospector has no choice to make, so the privilege draw happens right away.
  if (role === 'Prospector' && snapshot.turnState.actionPlayerId === result.playerId) {
    const prospected = resolveGameAction(sender, gameId, playerId => ({ type: 'PROSPECT', playerId }))
    if (prospected.type === 'action_performed') {
      snapshot = prospected.snapshot
    }
  }

  return {
    type: 'role_selected',
    gameId,
    playerId: result.playerId,
    role,
    snapshot
  }
}

export function resolveSkipAction(
  sender: PlayerProfile | null,
  gameId: string
): SkipActionResult {
  const result = resolveGameAction(sender, gameId, playerId => ({ type: 'SKIP_ACTION', playerId }))
  if (result.type === 'error') {
    return result
  }

  return {
    type: 'action_skipped',
    gameId,
    playerId: result.playerId,
    snapshot: result.snapshot
  }
}

function resolveGameActionError(error: unknown): ServerError {
  if (typeof error === 'object' && error !== null && 'statusMessage' in error) {
    const { statusMessage } = error as { statusMessage?: string }

    if (statusMessage === 'ILLEGAL_ACTION') {
      return {
        code: 'ILLEGAL_ACTION',
        message: 'This game action is not allowed in the current state.'
      }
    }

    if (statusMessage === 'GAME_ACCESS_DENIED') {
      return {
        code: 'GAME_ACCESS_DENIED',
        message: 'Only players in this game can perform actions.'
      }
    }

    if (statusMessage === 'GAME_ACTION_PLAYER_MISMATCH') {
      return {
        code: 'ILLEGAL_ACTION',
        message: 'Players can only perform their own game actions.'
      }
    }

    if (statusMessage === 'GAME_NOT_FOUND') {
      return {
        code: 'GAME_NOT_FOUND',
        message: 'Game does not exist or has been closed.'
      }
    }
  }

  return {
    code: 'GAME_ACTION_FAILED',
    message: 'Game action failed.'
  }
}

export function setupGameSocketServer(io: GameIoServer): GameSocketServer {
  const gameNamespace = io.of('/game')

  const removeRoomSocketListener = onRoomSocketEvent((event) => {
    if (event.type === 'room_updated') {
      gameNamespace.to(event.room.roomId).emit('server:room_updated', event.room)
      return
    }

    if (event.type === 'player_kicked') {
      gameNamespace.to(event.room.roomId).emit('server:player_kicked', { playerId: event.playerId })
      // After the notice, so the kicked player still learns about it.
      unsubscribePlayer(event.room.roomId, event.playerId)
      gameNamespace.to(event.room.roomId).emit('server:room_updated', event.room)
      return
    }

    if (event.type === 'player_left') {
      unsubscribePlayer(event.roomId, event.playerId)
      return
    }

    if (event.type === 'room_closed') {
      gameNamespace.to(event.roomId).emit('server:room_closed', { roomId: event.roomId })
      return
    }

    gameNamespace.to(event.roomId).emit('server:chat_message', event.message)
  })

  gameNamespace.on('connection', (socket) => {
    // Identity comes from the session cookie in the handshake, never from the client payload.
    const senderPromise = getAuthSessionFromRequest(socket.request).catch(() => null)
    // Registered before any handler awaits the sender, so a player is reachable before their first action.
    void senderPromise.then((sender) => {
      socket.data.playerId = sender?.playerId
    })

    socket.on('client:join_room', async (payload) => {
      const sender = await senderPromise
      const result = subscribe(socket, sender, payload.roomId)
      if (result.type === 'error') {
        socket.emit('server:error', result.error)
        return
      }

      socket.emit('server:room_joined', result.room)
    })

    socket.on('client:leave_room', async (payload) => {
      // Joining waits for the sender too; without this a leave could overtake an earlier join.
      await senderPromise
      socket.leave(payload.roomId)
    })

    socket.on('client:send_message', async (payload) => {
      const sender = await senderPromise
      const result = resolveSendMessage(sender, payload.roomId, payload.content)
      if (result.type === 'error') {
        socket.emit('server:error', result.error)
        return
      }

      subscribe(socket, sender, result.roomId)
      emitChatMessage(result.roomId, result.message)
    })

    socket.on('client:select_role', async (payload) => {
      const sender = await senderPromise
      const result = resolveSelectRole(sender, payload.gameId, payload.role)
      if (result.type === 'error') {
        socket.emit('server:error', result.error)
        return
      }

      subscribe(socket, sender, result.snapshot.roomId)
      gameNamespace.to(result.snapshot.roomId).emit('server:role_selected', {
        gameId: result.gameId,
        playerId: result.playerId,
        role: result.role
      })
      broadcastGameState(result.gameId, result.snapshot)
    })

    socket.on('client:skip_action', async (payload) => {
      const sender = await senderPromise
      const result = resolveSkipAction(sender, payload.gameId)
      if (result.type === 'error') {
        socket.emit('server:error', result.error)
        return
      }

      subscribe(socket, sender, result.snapshot.roomId)
      broadcastGameState(result.gameId, result.snapshot)
    })

    async function performGameAction(gameId: string, createAction: GameActionFactory): Promise<void> {
      const sender = await senderPromise
      const result = resolveGameAction(sender, gameId, createAction)
      if (result.type === 'error') {
        socket.emit('server:error', result.error)
        return
      }

      subscribe(socket, sender, result.snapshot.roomId)
      broadcastGameState(result.gameId, result.snapshot)
    }

    socket.on('client:prospect', payload => performGameAction(payload.gameId, playerId => ({ type: 'PROSPECT', playerId })))
    socket.on('client:build', payload => performGameAction(payload.gameId, playerId => ({
      type: 'BUILD',
      playerId,
      cardId: payload.cardId,
      payment: payload.payment
    })))
    socket.on('client:produce', payload => performGameAction(payload.gameId, playerId => ({
      type: 'PRODUCE',
      playerId,
      buildingIds: payload.buildingIds
    })))
    socket.on('client:trade', payload => performGameAction(payload.gameId, playerId => ({
      type: 'TRADE',
      playerId,
      buildingIds: payload.buildingIds
    })))
    socket.on('client:councillor_select', payload => performGameAction(payload.gameId, playerId => ({
      type: 'COUNCIL',
      playerId,
      keptCardIds: payload.keptCardIds,
      discardedCardIds: payload.discardedCardIds
    })))
    socket.on('client:discard', payload => performGameAction(payload.gameId, playerId => ({
      type: 'DISCARD',
      playerId,
      cardIds: payload.cardIds
    })))
  })

  /** The only way into a room's broadcasts; someone without a seat is never subscribed. */
  function subscribe(socket: GameSocket, player: PlayerProfile | null, roomId: string): JoinRoomResult {
    const result = resolveJoinRoom(player, roomId)
    if (result.type === 'room_joined') {
      socket.join(result.room.roomId)
    }
    return result
  }

  /** Stop the room's broadcasts on every connection the player has open. */
  function unsubscribePlayer(roomId: string, playerId: string): void {
    for (const socket of gameNamespace.sockets.values()) {
      if (socket.data.playerId === playerId) {
        socket.leave(roomId)
      }
    }
  }

  function broadcastGameState(gameId: string, snapshot: GameSnapshot): void {
    for (const { profile } of snapshot.players) {
      // A seated player gets the state even before subscribing. Without a seat, only a connection
      // still subscribed does: the players left behind when the host closed the room mid-game.
      const isSeated = resolveJoinRoom(profile, snapshot.roomId).type === 'room_joined'
      const view = createGameView(snapshot, profile.playerId)
      for (const socket of gameNamespace.sockets.values()) {
        if (socket.data.playerId === profile.playerId && (isSeated || socket.rooms.has(snapshot.roomId))) {
          socket.emit('server:game_state_updated', view)
        }
      }
    }

    const room = gameNamespace.to(snapshot.roomId)

    if (snapshot.phase === 'ROUND_ROLE_SELECTION') {
      room.emit('server:role_selection_start', { gameId, playerId: snapshot.turnState.activePlayerId })
    }
    else if (snapshot.phase === 'ROUND_ACTION_RESOLUTION' && snapshot.turnState.actionPlayerId && snapshot.turnState.selectedRole) {
      room.emit('server:action_prompt', {
        gameId,
        playerId: snapshot.turnState.actionPlayerId,
        role: snapshot.turnState.selectedRole
      })
    }
  }

  return {
    close: () => {
      removeRoomSocketListener()
      io.close()
    }
  }
}
