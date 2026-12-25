// @vitest-environment node
import { createServer } from 'node:http'
import type { IncomingMessage, Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createApp, createRouter, defineEventHandler, getRouterParam, toNodeListener } from 'h3'
import type { H3Event } from 'h3'
import { Server } from 'socket.io'
import { io as connectClient } from 'socket.io-client'
import type { Socket as ClientSocket } from 'socket.io-client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setupGameSocketServer } from '~~/server/utils/gameSocketServer'
import type { GameIoServer, GameSocketServer } from '~~/server/utils/gameSocketServer'
import { clearGameStoreForTest } from '~~/server/utils/gameStore'
import { startGameForRoom } from '~~/server/utils/gameLifecycle'
import { emitChatMessage, emitRoomUpdated } from '~~/server/utils/roomSocketEvents'
import { clearRoomStoreForTest, createRoomForPlayer, getRoom, joinRoom, setPlayerReady } from '~~/server/utils/roomStore'
import type { ClientToServerEvents, ServerToClientEvents } from '~~/types/events'
import type { PlayerProfile } from '~~/types/player'
import type { Room } from '~~/types/room'

// Only the sealed session cookie is replaced: a plain header says who is signed in.
vi.mock('~~/server/utils/authSession', () => {
  function profileOf(request: IncomingMessage): PlayerProfile | null {
    const playerId = request.headers['x-test-player']
    return typeof playerId === 'string' ? player(playerId) : null
  }
  return {
    getAuthSessionFromRequest: async (request: IncomingMessage) => profileOf(request),
    requireAuthSession: async (event: H3Event) => profileOf(event.node.req)
  }
})

type TestClient = ClientSocket<ServerToClientEvents, ClientToServerEvents>
interface ReceivedEvent { name: string; payload: unknown }

function player(playerId: string): PlayerProfile {
  return { playerId, provider: 'guest', username: `player-${playerId}`, avatar: null }
}

let httpServer: HttpServer
let gameSocketServer: GameSocketServer
let baseUrl: string
let clients: TestClient[]
const received = new Map<TestClient, ReceivedEvent[]>()

function connectAs(playerId: string | null): TestClient {
  const client: TestClient = connectClient(`${baseUrl}/game`, {
    transports: ['polling'],
    forceNew: true,
    extraHeaders: playerId ? { 'x-test-player': playerId } : {}
  })
  const events: ReceivedEvent[] = []
  received.set(client, events)
  client.onAny((name: string, payload: unknown) => events.push({ name, payload }))
  clients.push(client)
  return client
}

function eventNames(client: TestClient): string[] {
  return (received.get(client) ?? []).map(event => event.name)
}

function chatContents(client: TestClient): string[] {
  return (received.get(client) ?? [])
    .filter(event => event.name === 'server:chat_message')
    .map(event => (event.payload as { content: string }).content)
}

function lastError(client: TestClient): unknown {
  return (received.get(client) ?? []).filter(event => event.name === 'server:error').at(-1)?.payload
}

/**
 * Wait until everything sent to and from the client so far has arrived. Events keep their
 * order on one connection, so the answer to a request made now comes after all of them.
 */
async function settle(client: TestClient): Promise<void> {
  const errorsBefore = eventNames(client).filter(name => name === 'server:error').length
  client.emit('client:send_message', { roomId: 'settle', content: '' })
  await vi.waitFor(() => {
    expect(eventNames(client).filter(name => name === 'server:error').length).toBeGreaterThan(errorsBefore)
  })
  received.get(client)!.splice(eventNames(client).lastIndexOf('server:error'), 1)
}

async function subscribe(playerId: string | null, roomId: string): Promise<TestClient> {
  const client = connectAs(playerId)
  client.emit('client:join_room', { roomId })
  await settle(client)
  return client
}

function say(room: Room, content: string): void {
  emitChatMessage(room.roomId, { playerId: 'host', username: 'player-host', content, sentAt: 1 })
}

async function post(path: string, playerId: string): Promise<void> {
  const response = await fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'x-test-player': playerId } })
  expect(response.status).toBe(200)
}

function createRoomWithGuest(): Room {
  const room = createRoomForPlayer(player('host'), { visibility: 'public' })
  return joinRoom(room.roomId, player('guest'))
}

function startFullGame(): Room {
  const waitingRoom = createRoomWithGuest()
  for (const playerId of ['p3', 'p4']) {
    joinRoom(waitingRoom.roomId, player(playerId))
  }
  for (const playerId of ['guest', 'p3', 'p4']) {
    setPlayerReady(waitingRoom.roomId, player(playerId), { isReady: true })
  }
  return startGameForRoom(waitingRoom.roomId, player('host'))
}

beforeEach(async () => {
  clearGameStoreForTest()
  clearRoomStoreForTest()
  clients = []
  received.clear()

  // Nitro auto-imports these into the route files.
  vi.stubGlobal('defineEventHandler', defineEventHandler)
  vi.stubGlobal('getRouterParam', getRouterParam)
  const { default: kickRoute } = await import('~~/server/api/rooms/[roomId]/kick/[playerId].post')
  const { default: leaveRoute } = await import('~~/server/api/rooms/[roomId]/leave.post')
  const router = createRouter()
    .post('/api/rooms/:roomId/kick/:playerId', kickRoute)
    .post('/api/rooms/:roomId/leave', leaveRoute)

  httpServer = createServer(toNodeListener(createApp().use(router)))
  const io: GameIoServer = new Server(httpServer, { transports: ['polling'] })
  gameSocketServer = setupGameSocketServer(io)
  await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`
})

afterEach(() => {
  clients.forEach(client => client.disconnect())
  gameSocketServer.close()
  vi.unstubAllGlobals()
})

describe('subscribing to a room', () => {
  it('sends the room and its broadcasts to a seated player', async () => {
    const room = createRoomWithGuest()
    const guest = await subscribe('guest', room.roomId)

    say(room, 'hello')
    await settle(guest)

    expect(received.get(guest)![0]).toEqual({ name: 'server:room_joined', payload: room })
    expect(chatContents(guest)).toEqual(['hello'])
  })

  it('lets a seated player subscribe again after reconnecting', async () => {
    const room = createRoomWithGuest()
    const firstConnection = await subscribe('guest', room.roomId)
    firstConnection.disconnect()

    const guest = await subscribe('guest', room.roomId)
    say(room, 'welcome back')
    await settle(guest)

    expect(chatContents(guest)).toEqual(['welcome back'])
  })

  it.each([
    { who: 'a signed-out visitor', playerId: null, code: 'AUTH_ERROR' },
    { who: 'a player outside the room', playerId: 'stranger', code: 'ROOM_ACCESS_DENIED' }
  ])('answers $who with $code and sends no broadcasts', async ({ playerId, code }) => {
    const room = createRoomWithGuest()
    const outsider = await subscribe(playerId, room.roomId)
    expect(lastError(outsider)).toMatchObject({ code })

    say(room, 'members only')
    emitRoomUpdated(room)
    await settle(outsider)

    expect(eventNames(outsider)).toEqual(['server:error'])
  })

  it('stays unsubscribed when the player leaves the channel right after joining', async () => {
    const room = createRoomWithGuest()
    const guest = connectAs('guest')
    guest.emit('client:join_room', { roomId: room.roomId })
    guest.emit('client:leave_room', { roomId: room.roomId })
    await settle(guest)

    say(room, 'too late')
    await settle(guest)

    expect(chatContents(guest)).toEqual([])
  })
})

describe('losing the seat in a room', () => {
  it('tells every connection of a kicked player, then sends them nothing more', async () => {
    const room = createRoomWithGuest()
    const host = await subscribe('host', room.roomId)
    const guestTabs = [await subscribe('guest', room.roomId), await subscribe('guest', room.roomId)]

    await post(`/api/rooms/${room.roomId}/kick/guest`, 'host')
    say(room, 'after kick')
    await Promise.all([host, ...guestTabs].map(settle))

    for (const tab of guestTabs) {
      expect(eventNames(tab)).toEqual(['server:room_joined', 'server:player_kicked'])
    }
    expect(eventNames(host)).toEqual(['server:room_joined', 'server:player_kicked', 'server:room_updated', 'server:chat_message'])
  })

  it('lets a kicked player subscribe again after joining the room again', async () => {
    const room = createRoomWithGuest()
    const guest = await subscribe('guest', room.roomId)
    await post(`/api/rooms/${room.roomId}/kick/guest`, 'host')

    joinRoom(room.roomId, player('guest'))
    guest.emit('client:join_room', { roomId: room.roomId })
    await settle(guest)
    say(room, 'back again')
    await settle(guest)

    expect(chatContents(guest)).toContain('back again')
  })

  it('stops every connection of a player who leaves, while the others stay subscribed', async () => {
    const room = createRoomWithGuest()
    const host = await subscribe('host', room.roomId)
    const guestTabs = [await subscribe('guest', room.roomId), await subscribe('guest', room.roomId)]

    await post(`/api/rooms/${room.roomId}/leave`, 'guest')
    say(room, 'after leave')
    await Promise.all([host, ...guestTabs].map(settle))

    for (const tab of guestTabs) {
      expect(eventNames(tab)).toEqual(['server:room_joined'])
    }
    expect(eventNames(host)).toEqual(['server:room_joined', 'server:room_updated', 'server:chat_message'])
  })

  it('tells everyone the room closed when the host leaves, then sends the host nothing more', async () => {
    const room = createRoomWithGuest()
    const host = await subscribe('host', room.roomId)
    const guest = await subscribe('guest', room.roomId)

    await post(`/api/rooms/${room.roomId}/leave`, 'host')
    say(room, 'after close')
    await Promise.all([host, guest].map(settle))

    expect(eventNames(host)).toEqual(['server:room_joined', 'server:room_closed'])
    expect(eventNames(guest)).toContain('server:room_closed')
  })

  it('keeps a kicked player in another room subscribed there', async () => {
    const room = createRoomWithGuest()
    const otherRoom = createRoomForPlayer(player('guest'), { visibility: 'private' })
    const guest = await subscribe('guest', otherRoom.roomId)

    await post(`/api/rooms/${room.roomId}/kick/guest`, 'host')
    say(otherRoom, 'still here')
    await settle(guest)

    expect(chatContents(guest)).toEqual(['still here'])
  })

  it('does not subscribe a kicked player again through a game action', async () => {
    const room = startFullGame()
    const host = await subscribe('host', room.roomId)
    const guest = await subscribe('guest', room.roomId)
    await post(`/api/rooms/${room.roomId}/kick/guest`, 'host')

    host.emit('client:select_role', { gameId: room.gameId!, role: 'Prospector' })
    await settle(host)
    guest.emit('client:skip_action', { gameId: room.gameId! })
    await settle(guest)
    say(getRoom(room.roomId), 'after action')
    await settle(guest)

    expect(chatContents(guest)).toEqual([])
    expect(eventNames(guest)).not.toContain('server:game_state_updated')
    expect(eventNames(host)).toContain('server:game_state_updated')
  })

  it('sends no game state to a kicked player who connects again', async () => {
    const room = startFullGame()
    const host = await subscribe('host', room.roomId)
    await post(`/api/rooms/${room.roomId}/kick/guest`, 'host')
    const guest = await subscribe('guest', room.roomId)

    host.emit('client:select_role', { gameId: room.gameId!, role: 'Prospector' })
    await settle(host)
    await settle(guest)

    expect(eventNames(host)).toContain('server:game_state_updated')
    expect(eventNames(guest)).toEqual(['server:error'])
  })

  it('keeps the game going for the players left behind when the host leaves', async () => {
    const room = startFullGame()
    const host = await subscribe('host', room.roomId)
    const guest = await subscribe('guest', room.roomId)
    await post(`/api/rooms/${room.roomId}/leave`, 'host')

    host.emit('client:select_role', { gameId: room.gameId!, role: 'Prospector' })
    await settle(host)
    await settle(guest)

    expect(eventNames(guest)).toContain('server:game_state_updated')
    expect(eventNames(host)).not.toContain('server:game_state_updated')
  })
})
