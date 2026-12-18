import { describe, expect, it, vi } from 'vitest'
import { joinCurrentSocketRoom, joinSocketRoom, nextCurrentRoom, type RoomSocketClient } from '~~/app/composables/useRoom'
import type { Room } from '~~/types/room'

function room(roomId = 'room-1'): Room {
  return {
    roomId,
    roomCode: 'ABC123',
    gameId: null,
    hostPlayerId: 'host',
    visibility: 'public',
    status: 'waiting',
    players: [],
    createdAt: 1,
    updatedAt: 1,
    maxPlayers: 4
  }
}

function socket(active: boolean): RoomSocketClient {
  return {
    active,
    connect: vi.fn(),
    emit: vi.fn()
  }
}

describe('useRoom socket helpers', () => {
  it('connects a disconnected socket before joining the room', () => {
    const gameSocket = socket(false)

    joinSocketRoom(gameSocket, 'room-1')

    expect(gameSocket.connect).toHaveBeenCalledOnce()
    expect(gameSocket.emit).toHaveBeenCalledWith('client:join_room', { roomId: 'room-1' })
  })

  it('does not connect again while the socket is still connecting', () => {
    const gameSocket = socket(true)

    joinSocketRoom(gameSocket, 'room-1')

    expect(gameSocket.connect).not.toHaveBeenCalled()
    expect(gameSocket.emit).toHaveBeenCalledWith('client:join_room', { roomId: 'room-1' })
  })

  it('rejoins the current room when the socket connect event fires', () => {
    const gameSocket = socket(true)

    joinCurrentSocketRoom(gameSocket, room('room-2'))

    expect(gameSocket.connect).not.toHaveBeenCalled()
    expect(gameSocket.emit).toHaveBeenCalledWith('client:join_room', { roomId: 'room-2' })
  })

  it('does not emit a join event when there is no current room', () => {
    const gameSocket = socket(true)

    joinCurrentSocketRoom(gameSocket, null)

    expect(gameSocket.connect).not.toHaveBeenCalled()
    expect(gameSocket.emit).not.toHaveBeenCalled()
  })
})

describe('nextCurrentRoom', () => {
  const finishedGameRoom: Room = { ...room('old-room'), status: 'playing', gameId: 'old-game' }

  it('switches to a room the player enters, even with an older room still current', () => {
    const newRoom = room('new-room')

    expect(nextCurrentRoom(finishedGameRoom, newRoom, true)).toBe(newRoom)
  })

  it('keeps the open room when a broadcast is about another room', () => {
    expect(nextCurrentRoom(finishedGameRoom, room('other-room'), false)).toBe(finishedGameRoom)
  })

  it('refreshes the open room from its own broadcast', () => {
    const updated = { ...finishedGameRoom, updatedAt: 2 }

    expect(nextCurrentRoom(finishedGameRoom, updated, false)).toBe(updated)
  })

  it('takes any room when none is open', () => {
    const arriving = room('arriving')

    expect(nextCurrentRoom(null, arriving, false)).toBe(arriving)
  })
})
