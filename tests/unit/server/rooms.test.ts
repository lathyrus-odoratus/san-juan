import { beforeEach, describe, expect, it } from 'vitest'
import type { PlayerProfile } from '~~/types/player'
import {
  clearRoomStoreForTest,
  createRoomForPlayer,
  getRoom,
  joinRoom,
  kickPlayer,
  leaveRoom,
  listRooms,
  listRoomsForPlayer,
  setPlayerReady,
  startRoom
} from '~~/server/utils/roomStore'

function player(playerId: string): PlayerProfile {
  return {
    playerId,
    username: `player-${playerId}`,
    avatar: null
  }
}

describe('roomStore', () => {
  beforeEach(() => {
    clearRoomStoreForTest()
  })

  it('creates a waiting room with host ready by default', () => {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'public' })

    expect(room.status).toBe('waiting')
    expect(room.visibility).toBe('public')
    expect(room.hostPlayerId).toBe('host')
    expect(room.players).toEqual([
      expect.objectContaining({
        playerId: 'host',
        isHost: true,
        isReady: true
      })
    ])
  })

  it('lists public rooms after creation and hides private rooms', () => {
    const publicRoom = createRoomForPlayer(player('host'), { visibility: 'public' })
    createRoomForPlayer(player('private-host'), { visibility: 'private' })

    expect(listRooms()).toEqual([
      expect.objectContaining({
        roomId: publicRoom.roomId,
        status: 'waiting',
        visibility: 'public'
      })
    ])
  })

  it('returns room details by room id', () => {
    const room = createRoomForPlayer(player('host'), { visibility: 'public' })

    expect(getRoom(room.roomId)).toEqual(room)
  })

  it('allows players to join by room id or room code until the room is full', () => {
    const room = createRoomForPlayer(player('host'), { visibility: 'public' })

    joinRoom(room.roomId, player('p1'))
    joinRoom(room.roomCode, player('p2'))
    const fullRoom = joinRoom(room.roomId, player('p3'))

    expect(fullRoom.players).toHaveLength(4)
    expect(() => joinRoom(room.roomId, player('p4'))).toThrow('ROOM_FULL')
  })

  it('finds the room code with surrounding spaces or in lower case', () => {
    const room = createRoomForPlayer(player('host'), { visibility: 'private' })

    const joined = joinRoom(` ${room.roomCode.toLowerCase()} `, player('p1'))

    expect(joined.roomId).toBe(room.roomId)
    expect(joined.players.map(roomPlayer => roomPlayer.playerId)).toEqual(['host', 'p1'])
  })

  it('rejects an unknown room code', () => {
    expect(() => joinRoom('ZZZZZZ', player('p1'))).toThrow('ROOM_NOT_FOUND')
  })

  it('returns the started room to a seated player and rejects everyone else', () => {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'private' })
    for (const playerId of ['p1', 'p2', 'p3']) {
      joinRoom(room.roomId, player(playerId))
      setPlayerReady(room.roomId, player(playerId), { isReady: true })
    }
    startRoom(room.roomId, host, 'game_1')

    expect(joinRoom(room.roomCode, player('p2'))).toMatchObject({ roomId: room.roomId, status: 'playing', gameId: 'game_1' })
    expect(() => joinRoom(room.roomCode, player('p4'))).toThrow('ROOM_NOT_JOINABLE')
  })

  it('blocks host from starting before the room has four players', () => {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'public' })

    expect(() => startRoom(room.roomId, host)).toThrow('ROOM_NOT_FULL')
  })

  it('requires every player to be ready before host starts the room', () => {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'public' })
    joinRoom(room.roomId, player('p1'))
    joinRoom(room.roomId, player('p2'))
    joinRoom(room.roomId, player('p3'))

    expect(() => startRoom(room.roomId, host)).toThrow('PLAYERS_NOT_READY')

    setPlayerReady(room.roomId, player('p1'), { isReady: true })
    setPlayerReady(room.roomId, player('p2'), { isReady: true })
    setPlayerReady(room.roomId, player('p3'), { isReady: true })

    expect(startRoom(room.roomId, host).status).toBe('playing')
  })

  it('blocks non-host players from kicking or starting', () => {
    const host = player('host')
    const guest = player('guest')
    const room = createRoomForPlayer(host, { visibility: 'public' })
    joinRoom(room.roomId, guest)

    expect(() => kickPlayer(room.roomId, host.playerId, guest)).toThrow('HOST_ONLY')
    expect(() => startRoom(room.roomId, guest)).toThrow('HOST_ONLY')
  })

  it('removes kicked players from the room', () => {
    const host = player('host')
    const guest = player('guest')
    const room = createRoomForPlayer(host, { visibility: 'public' })
    joinRoom(room.roomId, guest)

    const updatedRoom = kickPlayer(room.roomId, guest.playerId, host)

    expect(updatedRoom.players.map(roomPlayer => roomPlayer.playerId)).toEqual(['host'])
  })

  it('removes non-host players when they leave', () => {
    const host = player('host')
    const guest = player('guest')
    const room = createRoomForPlayer(host, { visibility: 'public' })
    joinRoom(room.roomId, guest)

    const updatedRoom = leaveRoom(room.roomId, guest)

    expect(updatedRoom.status).toBe('waiting')
    expect(updatedRoom.players.map(roomPlayer => roomPlayer.playerId)).toEqual([host.playerId])
  })

  it('closes the room when the host leaves', () => {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'public' })
    joinRoom(room.roomId, player('guest'))

    const closedRoom = leaveRoom(room.roomId, host)

    expect(closedRoom.status).toBe('closed')
    expect(closedRoom.players).toHaveLength(0)
    expect(() => getRoom(room.roomId)).toThrow('ROOM_NOT_FOUND')
  })

  it('lists the rooms a player is seated in, private ones included', () => {
    const me = player('me')
    const privateRoom = createRoomForPlayer(player('host'), { visibility: 'private' })
    joinRoom(privateRoom.roomId, me)
    const publicRoom = createRoomForPlayer(me, { visibility: 'public' })

    const roomIds = listRoomsForPlayer('me').map(room => room.roomId)

    expect(roomIds).toHaveLength(2)
    expect(roomIds).toEqual(expect.arrayContaining([privateRoom.roomId, publicRoom.roomId]))
  })

  it('leaves out rooms the player is not in, has left, or that are closed', () => {
    const me = player('me')
    createRoomForPlayer(player('other'), { visibility: 'private' })
    const leftRoom = createRoomForPlayer(player('host-a'), { visibility: 'public' })
    joinRoom(leftRoom.roomId, me)
    leaveRoom(leftRoom.roomId, me)
    const closedRoom = createRoomForPlayer(player('host-b'), { visibility: 'private' })
    joinRoom(closedRoom.roomId, me)
    leaveRoom(closedRoom.roomId, player('host-b'))

    expect(listRoomsForPlayer('me')).toEqual([])
  })

  it('clears in-memory rooms after store reset', () => {
    createRoomForPlayer(player('host'), { visibility: 'public' })

    clearRoomStoreForTest()

    expect(listRooms()).toEqual([])
  })
})
