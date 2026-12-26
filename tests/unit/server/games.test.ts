import { beforeEach, describe, expect, it } from 'vitest'
import type { PlayerProfile } from '~~/types/player'
import { clearGameStoreForTest, createGameForRoom, dispatchGameActionForPlayer, endGameForTest, getGameLog, getGameResult, getGameState } from '~~/server/utils/gameStore'
import { clearRoomStoreForTest, createRoomForPlayer, joinRoom, setPlayerReady, startRoom, assignRoomGame } from '~~/server/utils/roomStore'
import { listReturnableRooms, startGameForRoom } from '~~/server/utils/gameLifecycle'

function player(playerId: string): PlayerProfile {
  return {
    playerId,
    username: `player-${playerId}`,
    avatar: null
  }
}

function createStartedRoom(): ReturnType<typeof startRoom> {
  const host = player('host')
  const room = createRoomForPlayer(host, { visibility: 'public' })
  const players = [player('p1'), player('p2'), player('p3')]

  for (const roomPlayer of players) {
    joinRoom(room.roomId, roomPlayer)
    setPlayerReady(room.roomId, roomPlayer, { isReady: true })
  }

  return startRoom(room.roomId, host)
}

describe('gameStore', () => {
  beforeEach(() => {
    clearGameStoreForTest()
    clearRoomStoreForTest()
  })

  it('creates a game snapshot from started room players', () => {
    const room = createStartedRoom()
    const snapshot = createGameForRoom(room)

    expect(snapshot.roomId).toBe(room.roomId)
    expect(snapshot.hostPlayerId).toBe(room.hostPlayerId)
    expect(snapshot.phase).toBe('ROUND_ROLE_SELECTION')
    expect(snapshot.turnState).toEqual(expect.objectContaining({
      round: 1,
      governorPlayerId: room.hostPlayerId,
      activePlayerId: room.hostPlayerId,
      actionPlayerId: null,
      selectedRole: null,
      selectedRoles: [],
      completedPlayerIds: [],
      priceCard: null,
      pendingTrades: []
    }))
    expect(snapshot.players.map(gamePlayer => gamePlayer.profile.playerId)).toEqual([
      'host',
      'p1',
      'p2',
      'p3'
    ])
    expect(snapshot.players.every(gamePlayer => gamePlayer.hand.length === 4)).toBe(true)
    expect(snapshot.players.every(gamePlayer => gamePlayer.buildings.length === 1)).toBe(true)
    expect(snapshot.players.every(gamePlayer => gamePlayer.buildings[0] === 'indigo_plant')).toBe(true)
    expect(snapshot.deckState).toHaveLength(90)
    expect(snapshot.discardState).toEqual([])
  })

  it('requires a full four-player room before creating a game snapshot', () => {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'public' })

    expect(() => createGameForRoom(room)).toThrow('GAME_REQUIRES_FOUR_PLAYERS')
  })

  it('returns state, result, and log for game players', () => {
    const room = createStartedRoom()
    const snapshot = createGameForRoom(room)
    const host = player('host')

    expect(getGameState(snapshot.gameId, host)).toMatchObject({
      gameId: snapshot.gameId,
      phase: 'ROUND_ROLE_SELECTION',
      hand: snapshot.players[0]!.hand,
      turnState: snapshot.turnState
    })
    expect(getGameResult(snapshot.gameId, host)).toEqual({
      gameId: snapshot.gameId,
      isGameOver: false,
      winner: null,
      players: snapshot.players.map(gamePlayer => ({
        playerId: gamePlayer.profile.playerId,
        username: gamePlayer.profile.username,
        score: 1,
        isWinner: false
      }))
    })
    expect(getGameLog(snapshot.gameId, host)).toEqual([
      expect.objectContaining({
        gameId: snapshot.gameId,
        type: 'GAME_CREATED',
        payload: {
          roomId: room.roomId,
          playerIds: room.players.map(roomPlayer => roomPlayer.playerId),
          governorPlayerId: 'host'
        }
      })
    ])
  })

  it('blocks non-player access to game state', () => {
    const room = createStartedRoom()
    const snapshot = createGameForRoom(room)

    expect(() => getGameState(snapshot.gameId, player('outsider'))).toThrow('GAME_ACCESS_DENIED')
    expect(() => getGameResult(snapshot.gameId, player('outsider'))).toThrow('GAME_ACCESS_DENIED')
    expect(() => getGameLog(snapshot.gameId, player('outsider'))).toThrow('GAME_ACCESS_DENIED')
  })

  it('attaches created game id back to the started room', () => {
    const startedRoom = createStartedRoom()
    const snapshot = createGameForRoom(startedRoom)
    const roomWithGame = assignRoomGame(startedRoom.roomId, snapshot.gameId)

    expect(roomWithGame.status).toBe('playing')
    expect(roomWithGame.gameId).toBe(snapshot.gameId)
  })

  it('starts a room and returns a room with gameId for API response', () => {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'public' })
    const players = [player('p1'), player('p2'), player('p3')]

    for (const roomPlayer of players) {
      joinRoom(room.roomId, roomPlayer)
      setPlayerReady(room.roomId, roomPlayer, { isReady: true })
    }

    const startedRoom = startGameForRoom(room.roomId, host)

    expect(startedRoom.status).toBe('playing')
    expect(startedRoom.gameId).toEqual(expect.stringMatching(/^game_/))
    expect(getGameState(startedRoom.gameId ?? '', host)).toEqual(expect.objectContaining({
      gameId: startedRoom.gameId,
      roomId: room.roomId
    }))
  })

  it('returns GAME_NOT_FOUND for missing games', () => {
    expect(() => getGameState('missing-game', player('host'))).toThrow('GAME_NOT_FOUND')
  })

  it('dispatches role selection actions and appends game log entries', () => {
    const room = createStartedRoom()
    const snapshot = createGameForRoom(room)
    const nextSnapshot = dispatchGameActionForPlayer(snapshot.gameId, player('host'), {
      type: 'SELECT_ROLE',
      playerId: 'host',
      role: 'Builder'
    })

    expect(nextSnapshot.phase).toBe('ROUND_ACTION_RESOLUTION')
    expect(nextSnapshot.turnState.selectedRole).toBe('Builder')
    expect(getGameLog(snapshot.gameId, player('host'))).toEqual([
      expect.objectContaining({ type: 'GAME_CREATED' }),
      expect.objectContaining({
        type: 'SELECT_ROLE',
        payload: { playerId: 'host', role: 'Builder' }
      })
    ])
  })

  it('blocks game actions for a different player id', () => {
    const room = createStartedRoom()
    const snapshot = createGameForRoom(room)

    expect(() => dispatchGameActionForPlayer(snapshot.gameId, player('host'), {
      type: 'SELECT_ROLE',
      playerId: 'p1',
      role: 'Builder'
    })).toThrow('GAME_ACTION_PLAYER_MISMATCH')
  })
})

describe('listReturnableRooms', () => {
  beforeEach(() => {
    clearGameStoreForTest()
    clearRoomStoreForTest()
  })

  function startPrivateGame(): ReturnType<typeof startGameForRoom> {
    const host = player('host')
    const room = createRoomForPlayer(host, { visibility: 'private' })
    for (const roomPlayer of [player('p1'), player('p2'), player('p3')]) {
      joinRoom(room.roomId, roomPlayer)
      setPlayerReady(room.roomId, roomPlayer, { isReady: true })
    }
    return startGameForRoom(room.roomId, host)
  }

  it('lists a private game in progress so its players can return', () => {
    const room = startPrivateGame()

    expect(listReturnableRooms(player('p1'))).toEqual([
      expect.objectContaining({ roomId: room.roomId, status: 'playing', gameId: room.gameId })
    ])
  })

  it('lists a waiting room the player has not started yet', () => {
    const room = createRoomForPlayer(player('host'), { visibility: 'private' })

    expect(listReturnableRooms(player('host')).map(listed => listed.roomId)).toEqual([room.roomId])
  })

  it('leaves out games that are over and games the player is not in', () => {
    const room = startPrivateGame()

    expect(listReturnableRooms(player('outsider'))).toEqual([])

    endGameForTest(room.gameId ?? '')

    expect(listReturnableRooms(player('p1'))).toEqual([])
  })
})
