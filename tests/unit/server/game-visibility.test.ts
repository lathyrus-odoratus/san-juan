// @vitest-environment node
import { createServer } from 'node:http'
import type { Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Server } from 'socket.io'
import { io as connect } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import buildingsData from '~~/data/cards.buildings.json'
import { useGameEngine } from '~~/app/composables/useGameEngine'
import { setupGameSocketServer } from '~~/server/utils/gameSocketServer'
import type { GameSocketServer } from '~~/server/utils/gameSocketServer'
import { clearGameStoreForTest, createGameForRoom, dispatchGameActionForPlayer, getGameLog, getGameState } from '~~/server/utils/gameStore'
import { clearRoomStoreForTest, createRoomForPlayer, joinRoom, setPlayerReady, startRoom } from '~~/server/utils/roomStore'
import type { ClientToServerEvents, ServerToClientEvents } from '~~/types/events'
import type { GameAction, GameSnapshot, GameView } from '~~/types/game'
import type { PlayerProfile } from '~~/types/player'

// Only the session cookie is faked: the handshake names the signed-in player in a header.
vi.mock('~~/server/utils/authSession', () => ({
  getAuthSessionFromRequest: async (request: { headers: Record<string, string | undefined> }) => {
    const playerId = request.headers['x-test-player']
    return playerId ? { playerId, username: `player-${playerId}`, avatar: null } : null
  }
}))

const PLAYER_IDS = ['host', 'p1', 'p2', 'p3']
const CARD_IDS = new Set(buildingsData.cards.map(card => card.id))

function player(playerId: string): PlayerProfile {
  return { playerId, username: `player-${playerId}`, avatar: null }
}

function startGame(): GameSnapshot {
  const host = player('host')
  const room = createRoomForPlayer(host, { visibility: 'public' })
  for (const guest of ['p1', 'p2', 'p3'].map(player)) {
    joinRoom(room.roomId, guest)
    setPlayerReady(room.roomId, guest, { isReady: true })
  }
  return createGameForRoom(startRoom(room.roomId, host))
}

function act(gameId: string, action: GameAction): GameSnapshot {
  return dispatchGameActionForPlayer(gameId, player(action.playerId), action)
}

/** Every card id found anywhere in a payload, as a sorted list with duplicates. */
function cardIdsIn(payload: unknown): string[] {
  const found: string[] = []
  JSON.stringify(payload, (_key, value: unknown) => {
    if (typeof value === 'string' && CARD_IDS.has(value)) {
      found.push(value)
    }
    return value
  })
  return found.sort()
}

/** The cards a player is allowed to see: everyone's buildings, their own hand, and `extra`. */
function visibleCards(snapshot: GameSnapshot, viewerId: string, extra: string[] = []): string[] {
  return [
    ...snapshot.players.flatMap(seat => seat.buildings),
    ...snapshot.players.find(seat => seat.profile.playerId === viewerId)!.hand,
    ...extra
  ].sort()
}

beforeEach(() => {
  clearGameStoreForTest()
  clearRoomStoreForTest()
})

describe('game state sent to a player', () => {
  it('contains the own hand and only counts for opponents, deck and discard', () => {
    const snapshot = startGame()

    for (const viewerId of PLAYER_IDS) {
      const view = getGameState(snapshot.gameId, player(viewerId))

      expect(view.hand).toEqual(snapshot.players.find(seat => seat.profile.playerId === viewerId)!.hand)
      expect(view.players.map(seat => seat.handCount)).toEqual([4, 4, 4, 4])
      expect(view.deckCount).toBe(90)
      expect(view.discardCount).toBe(0)
      expect(cardIdsIn(view)).toEqual(visibleCards(snapshot, viewerId))
    }
  })

  it('does not reveal the price cards still to come', () => {
    const snapshot = startGame()

    expect(getGameState(snapshot.gameId, player('host'))).not.toHaveProperty('priceDeck')
  })

  it('shows that a building holds a good, not which card it is', () => {
    const { gameId } = startGame()
    act(gameId, { type: 'SELECT_ROLE', playerId: 'host', role: 'Producer' })
    const snapshot = act(gameId, { type: 'PRODUCE', playerId: 'host', buildingIds: ['indigo_plant'] })

    for (const viewerId of PLAYER_IDS) {
      const view = getGameState(gameId, player(viewerId))

      expect(view.players.map(seat => seat.goods)).toEqual([
        { indigo_plant: true }, { indigo_plant: false }, { indigo_plant: false }, { indigo_plant: false }
      ])
      expect(cardIdsIn(view)).toEqual(visibleCards(snapshot, viewerId))
    }
  })

  it('offers the councillor cards only to the player choosing', () => {
    const { gameId } = startGame()
    const privileged = act(gameId, { type: 'SELECT_ROLE', playerId: 'host', role: 'Councillor' })
    const hostCards = privileged.deckState.slice(0, 5)

    expect(getGameState(gameId, player('host')).councilCards).toEqual(hostCards)
    for (const viewerId of ['p1', 'p2', 'p3']) {
      const view = getGameState(gameId, player(viewerId))
      expect(view.councilCards).toEqual([])
      expect(cardIdsIn(view)).toEqual(visibleCards(privileged, viewerId))
    }

    const next = act(gameId, {
      type: 'COUNCIL',
      playerId: 'host',
      keptCardIds: hostCards.slice(0, 1),
      discardedCardIds: hostCards.slice(1)
    })

    expect(getGameState(gameId, player('host')).councilCards).toEqual([])
    expect(getGameState(gameId, player('host')).discardCount).toBe(4)
    expect(getGameState(gameId, player('p1')).councilCards).toEqual(next.deckState.slice(0, 2))
  })

  it('cannot be recomputed from the ids every client knows', () => {
    const snapshot = startGame()
    const profiles = snapshot.players.map(seat => seat.profile)

    for (const seed of [snapshot.roomId, snapshot.gameId]) {
      expect(useGameEngine().createGame(seed, profiles).deckState).not.toEqual(snapshot.deckState)
    }
  })
})

describe('game log', () => {
  it('leaves out which cards were kept and discarded by the councillor', () => {
    const { gameId } = startGame()
    const drawn = act(gameId, { type: 'SELECT_ROLE', playerId: 'host', role: 'Councillor' }).deckState.slice(0, 5)
    act(gameId, { type: 'COUNCIL', playerId: 'host', keptCardIds: drawn.slice(0, 1), discardedCardIds: drawn.slice(1) })

    for (const viewerId of PLAYER_IDS) {
      const log = getGameLog(gameId, player(viewerId))
      expect(cardIdsIn(log)).toEqual([])
      expect(log.at(-1)).toMatchObject({ type: 'COUNCIL', payload: { playerId: 'host', keptCount: 1, discardedCount: 4 } })
    }
  })

  it('names the building but not the cards paid for it', () => {
    const { cardId, payment, gameId } = startBuildableGame()
    act(gameId, { type: 'BUILD', playerId: 'host', cardId, payment })

    const entry = getGameLog(gameId, player('p1')).at(-1)!
    expect(entry).toMatchObject({ type: 'BUILD', payload: { playerId: 'host', cardId, paymentCount: payment.length } })
    expect(cardIdsIn(entry)).toEqual([cardId])
  })

  it('leaves out which cards were discarded for the hand limit', () => {
    const { gameId } = startGame()
    const snapshot = playUntilHandLimit(gameId)
    const discarder = snapshot.players.find(seat => seat.profile.playerId === snapshot.turnState.actionPlayerId)!
    const cardIds = discarder.hand.slice(0, discarder.hand.length - 7)
    act(gameId, { type: 'DISCARD', playerId: discarder.profile.playerId, cardIds })

    const entry = getGameLog(gameId, player('p3')).find(logged => logged.type === 'DISCARD')!
    expect(entry.payload).toEqual({ playerId: discarder.profile.playerId, discardedCount: cardIds.length })
    expect(cardIdsIn(entry)).toEqual([])
  })
})

describe('game state broadcast', () => {
  type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>
  let httpServer: HttpServer
  let gameServer: GameSocketServer
  let sockets: TestSocket[]

  beforeEach(async () => {
    sockets = []
    httpServer = createServer()
    gameServer = setupGameSocketServer(new Server(httpServer))
    await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve))
  })

  afterEach(async () => {
    sockets.forEach(socket => socket.disconnect())
    gameServer.close()
  })

  function connectAs(playerId: string | null): TestSocket {
    const { port } = httpServer.address() as AddressInfo
    const socket: TestSocket = connect(`http://127.0.0.1:${port}/game`, {
      forceNew: true,
      transports: ['polling'],
      extraHeaders: playerId ? { 'x-test-player': playerId } : {}
    })
    sockets.push(socket)
    return socket
  }

  /** Ask for a room the player may not enter, and wait for the refusal. */
  function askToJoin(socket: TestSocket, roomId: string): Promise<unknown> {
    const refused = new Promise(resolve => socket.once('server:error', resolve))
    socket.emit('client:join_room', { roomId })
    return refused
  }

  async function join(playerId: string, roomId: string): Promise<TestSocket> {
    const socket = connectAs(playerId)
    const joined = new Promise(resolve => socket.once('server:room_joined', resolve))
    socket.emit('client:join_room', { roomId })
    await joined
    return socket
  }

  function nextState(socket: TestSocket): Promise<GameView> {
    return new Promise(resolve => socket.once('server:game_state_updated', resolve))
  }

  it('sends each player exactly what the state API returns to them', async () => {
    const { gameId, roomId } = startGame()
    const players = await Promise.all(PLAYER_IDS.map(playerId => join(playerId, roomId)))

    const received = Promise.all(players.map(nextState))
    players[0]!.emit('client:select_role', { gameId, role: 'Councillor' })
    const views = await received

    expect(views).toEqual(PLAYER_IDS.map(playerId => getGameState(gameId, player(playerId))))
    expect(views.map(view => view.councilCards.length)).toEqual([5, 0, 0, 0])
  })

  it('sends the state to every tab of a player', async () => {
    const { gameId, roomId } = startGame()
    const tabs = [await join('host', roomId), await join('host', roomId)]

    const received = Promise.all(tabs.map(nextState))
    tabs[0]!.emit('client:select_role', { gameId, role: 'Builder' })

    const [first, second] = await received
    expect(second).toEqual(first)
  })

  it('sends nothing about the game to connections that are not playing', async () => {
    const { gameId, roomId } = startGame()
    const host = await join('host', roomId)
    const others = [connectAs('outsider'), connectAs(null)]
    await Promise.all(others.map(socket => askToJoin(socket, roomId)))
    const onEvent = vi.fn()
    others.forEach(socket => socket.on('server:game_state_updated', onEvent).on('server:action_prompt', onEvent))

    const received = nextState(host)
    host.emit('client:select_role', { gameId, role: 'Builder' })
    await received
    // Events keep their order, so a second refusal means nothing sent earlier is still coming.
    await Promise.all(others.map(socket => askToJoin(socket, roomId)))

    expect(onEvent).not.toHaveBeenCalled()
  })

  it('reaches a seated player who is connected but has not joined the room channel yet', async () => {
    const { gameId, roomId } = startGame()
    const host = await join('host', roomId)
    const guest = connectAs('p1')
    // Any answer from the server means the connection knows who the player is.
    await askToJoin(guest, 'missing-room')

    const received = nextState(guest)
    host.emit('client:select_role', { gameId, role: 'Builder' })

    expect((await received).turnState.selectedRole).toBe('Builder')
  })
})

/** Deals are random, so starts games until the host can afford a building that costs at least one card. */
function startBuildableGame(): { gameId: string; cardId: string; payment: string[] } {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const { gameId } = startGame()
    const { hand } = act(gameId, { type: 'SELECT_ROLE', playerId: 'host', role: 'Builder' }).players[0]!
    for (const [index, cardId] of hand.entries()) {
      const price = buildingsData.cards.find(card => card.id === cardId)!.cost - 1
      const rest = hand.filter((_card, position) => position !== index)
      if (price >= 1 && price <= rest.length) {
        return { gameId, cardId, payment: rest.slice(0, price) }
      }
    }
  }
  throw new Error('No buildable hand was dealt')
}

/** Everyone keeps drawing cards and never builds, until someone holds more than 7. */
function playUntilHandLimit(gameId: string): GameSnapshot {
  let snapshot = act(gameId, { type: 'SELECT_ROLE', playerId: 'host', role: 'Prospector' })
  while (snapshot.phase !== 'ROUND_END_CHECK') {
    const { turnState } = snapshot
    if (snapshot.phase === 'ROUND_ROLE_SELECTION') {
      const role = (['Councillor', 'Prospector', 'Builder', 'Producer', 'Trader'] as const)
        .find(candidate => !turnState.selectedRoles.some(selected => selected.role === candidate))!
      snapshot = act(gameId, { type: 'SELECT_ROLE', playerId: turnState.activePlayerId, role })
    }
    else if (turnState.selectedRole === 'Prospector') {
      snapshot = act(gameId, { type: 'PROSPECT', playerId: turnState.actionPlayerId! })
    }
    else if (turnState.selectedRole === 'Councillor') {
      const playerId = turnState.actionPlayerId!
      const isPrivileged = turnState.selectedRoles.at(-1)!.playerId === playerId
      const cards = snapshot.deckState.slice(0, isPrivileged ? 5 : 2)
      snapshot = act(gameId, { type: 'COUNCIL', playerId, keptCardIds: cards.slice(0, 1), discardedCardIds: cards.slice(1) })
    }
    else {
      snapshot = act(gameId, { type: 'SKIP_ACTION', playerId: turnState.actionPlayerId! })
    }
  }
  return snapshot
}
