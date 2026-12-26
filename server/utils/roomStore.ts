import type { PlayerProfile } from '~~/types/player'
import type { CreateRoomRequest, ReadyRoomRequest, Room, RoomPlayer, RoomStatus, RoomVisibility } from '~~/types/room'
import { normalizeRoomCode } from '~~/app/utils/roomCode'

const MAX_ROOM_PLAYERS = 4
const ROOM_CODE_LENGTH = 6
const rooms = new Map<string, Room>()

function now(): number {
  return Date.now()
}

function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`
}

function createRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''

  for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)]
  }

  if ([...rooms.values()].some(room => room.roomCode === code)) {
    return createRoomCode()
  }

  return code
}

function toRoomPlayer(profile: PlayerProfile, isHost: boolean): RoomPlayer {
  return {
    ...profile,
    isHost,
    isReady: isHost
  }
}

function touchRoom(room: Room): Room {
  const updatedRoom = {
    ...room,
    updatedAt: now()
  }
  rooms.set(updatedRoom.roomId, updatedRoom)
  return updatedRoom
}

function cloneRoom(room: Room): Room {
  return {
    ...room,
    players: room.players.map(player => ({ ...player }))
  }
}

function findRoom(roomIdOrCode: string): Room | null {
  const roomCode = normalizeRoomCode(roomIdOrCode)
  return rooms.get(roomIdOrCode)
    ?? [...rooms.values()].find(room => room.roomCode === roomCode)
    ?? null
}

function requireRoom(roomIdOrCode: string): Room {
  const room = findRoom(roomIdOrCode)
  if (!room || room.status === 'closed') {
    throw createError({ statusCode: 404, statusMessage: 'ROOM_NOT_FOUND' })
  }
  return room
}

function requireRoomHost(room: Room, player: PlayerProfile): void {
  if (room.hostPlayerId !== player.playerId) {
    throw createError({ statusCode: 403, statusMessage: 'HOST_ONLY' })
  }
}

/** Seats are fixed once the game starts: the engine has no rules for playing on with fewer players. */
function requireUnlockedSeats(room: Room): void {
  if (room.status === 'playing') {
    throw createError({ statusCode: 409, statusMessage: 'ROOM_SEATS_LOCKED' })
  }
}

function normalizeVisibility(value: unknown): RoomVisibility {
  if (value === 'private') {
    return 'private'
  }

  return 'public'
}

export function listRooms(status?: RoomStatus): Room[] {
  return [...rooms.values()]
    .filter(room => room.visibility === 'public')
    .filter(room => room.status !== 'closed')
    .filter(room => !status || room.status === status)
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .map(cloneRoom)
}

/**
 * Rooms the player is still seated in, public or private, newest first.
 *
 * @param playerId The player to look up.
 * @returns Every room that is not closed and lists the player.
 */
export function listRoomsForPlayer(playerId: string): Room[] {
  return [...rooms.values()]
    .filter(room => room.status !== 'closed')
    .filter(room => room.players.some(roomPlayer => roomPlayer.playerId === playerId))
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .map(cloneRoom)
}

export function createRoomForPlayer(player: PlayerProfile, request: Partial<CreateRoomRequest> = {}): Room {
  const timestamp = now()
  const room: Room = {
    roomId: createId('room'),
    roomCode: createRoomCode(),
    gameId: null,
    hostPlayerId: player.playerId,
    visibility: normalizeVisibility(request.visibility),
    status: 'waiting',
    players: [toRoomPlayer(player, true)],
    createdAt: timestamp,
    updatedAt: timestamp,
    maxPlayers: MAX_ROOM_PLAYERS
  }

  rooms.set(room.roomId, room)
  return cloneRoom(room)
}

export function getRoom(roomIdOrCode: string): Room {
  return cloneRoom(requireRoom(roomIdOrCode))
}

export function joinRoom(roomIdOrCode: string, player: PlayerProfile): Room {
  const room = requireRoom(roomIdOrCode)

  // A seated player gets the room back, game started or not, so the lobby can send them to it.
  if (room.players.some(roomPlayer => roomPlayer.playerId === player.playerId)) {
    return cloneRoom(room)
  }

  if (room.status !== 'waiting') {
    throw createError({ statusCode: 409, statusMessage: 'ROOM_NOT_JOINABLE' })
  }

  if (room.players.length >= MAX_ROOM_PLAYERS) {
    throw createError({ statusCode: 409, statusMessage: 'ROOM_FULL' })
  }

  return cloneRoom(touchRoom({
    ...room,
    players: [...room.players, toRoomPlayer(player, false)]
  }))
}

export function leaveRoom(roomIdOrCode: string, player: PlayerProfile): Room {
  const room = requireRoom(roomIdOrCode)

  if (!room.players.some(roomPlayer => roomPlayer.playerId === player.playerId)) {
    throw createError({ statusCode: 403, statusMessage: 'NOT_IN_ROOM' })
  }

  requireUnlockedSeats(room)

  if (room.hostPlayerId === player.playerId) {
    return cloneRoom(touchRoom({
      ...room,
      status: 'closed',
      players: []
    }))
  }

  return cloneRoom(touchRoom({
    ...room,
    players: room.players.filter(roomPlayer => roomPlayer.playerId !== player.playerId)
  }))
}

export function setPlayerReady(roomIdOrCode: string, player: PlayerProfile, request: ReadyRoomRequest = {}): Room {
  const room = requireRoom(roomIdOrCode)

  if (!room.players.some(roomPlayer => roomPlayer.playerId === player.playerId)) {
    throw createError({ statusCode: 403, statusMessage: 'NOT_IN_ROOM' })
  }

  return cloneRoom(touchRoom({
    ...room,
    players: room.players.map((roomPlayer) => {
      if (roomPlayer.playerId !== player.playerId) {
        return roomPlayer
      }

      return {
        ...roomPlayer,
        isReady: typeof request.isReady === 'boolean' ? request.isReady : !roomPlayer.isReady
      }
    })
  }))
}

export function kickPlayer(roomIdOrCode: string, playerId: string, host: PlayerProfile): Room {
  const room = requireRoom(roomIdOrCode)
  requireRoomHost(room, host)
  requireUnlockedSeats(room)

  if (playerId === room.hostPlayerId) {
    throw createError({ statusCode: 400, statusMessage: 'CANNOT_KICK_HOST' })
  }

  if (!room.players.some(roomPlayer => roomPlayer.playerId === playerId)) {
    throw createError({ statusCode: 404, statusMessage: 'PLAYER_NOT_FOUND' })
  }

  return cloneRoom(touchRoom({
    ...room,
    players: room.players.filter(roomPlayer => roomPlayer.playerId !== playerId)
  }))
}

export function startRoom(roomIdOrCode: string, host: PlayerProfile, gameId?: string): Room {
  const room = requireRoom(roomIdOrCode)
  requireRoomHost(room, host)

  if (room.status !== 'waiting') {
    throw createError({ statusCode: 409, statusMessage: 'ROOM_NOT_STARTABLE' })
  }

  if (room.players.length !== MAX_ROOM_PLAYERS) {
    throw createError({ statusCode: 409, statusMessage: 'ROOM_NOT_FULL' })
  }

  if (!room.players.every(roomPlayer => roomPlayer.isReady)) {
    throw createError({ statusCode: 409, statusMessage: 'PLAYERS_NOT_READY' })
  }

  return cloneRoom(touchRoom({
    ...room,
    gameId: gameId ?? room.gameId,
    status: 'playing'
  }))
}

export function assignRoomGame(roomIdOrCode: string, gameId: string): Room {
  const room = requireRoom(roomIdOrCode)
  return cloneRoom(touchRoom({
    ...room,
    gameId
  }))
}

export function clearRoomStoreForTest(): void {
  rooms.clear()
}
