import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDevPlayer, getDevPlayerNumberByHost, getDevPlayerNumberById, getDevPlayerUrl } from '~~/modules/dev-players/runtime/devPlayers'
import { createDevGame } from '~~/modules/dev-players/runtime/server/createDevGame'
import { findDevOnlyCode } from '~~/scripts/check-production-build.mjs'
import { clearGameStoreForTest, getGameState } from '~~/server/utils/gameStore'
import { clearRoomStoreForTest, listRooms } from '~~/server/utils/roomStore'

describe('dev player addresses', () => {
  it('reads the player from p1 to p4 only', () => {
    expect(getDevPlayerNumberByHost('p1.localhost:3000')).toBe(1)
    expect(getDevPlayerNumberByHost('p4.localhost')).toBe(4)

    for (const host of ['localhost:3000', 'p0.localhost', 'p5.localhost', 'p1.localhost.example.com', 'p1.example.com', '']) {
      expect(getDevPlayerNumberByHost(host), host).toBeNull()
    }
  })

  it('keeps the page and its query when switching player', () => {
    expect(getDevPlayerUrl(2, '/game/abc?x=1', '3001')).toBe('http://p2.localhost:3001/game/abc?x=1')
    expect(getDevPlayerUrl(null, '/lobby', '')).toBe('http://localhost/lobby')
  })

  it('finds a dev player by id and no one else', () => {
    expect(getDevPlayerNumberById(getDevPlayer(3).playerId)).toBe(3)
    expect(getDevPlayerNumberById('someone-else')).toBeNull()
    expect(getDevPlayerNumberById(null)).toBeNull()
  })
})

describe('createDevGame', () => {
  beforeEach(() => {
    clearRoomStoreForTest()
    clearGameStoreForTest()
  })

  it('starts a private game with player 1 as host and governor', () => {
    const room = createDevGame()
    const state = getGameState(room.gameId ?? '', getDevPlayer(1))

    expect(room.status).toBe('playing')
    expect(state.players.map(player => player.profile.username)).toEqual(['玩家 1', '玩家 2', '玩家 3', '玩家 4'])
    expect(state.turnState.governorPlayerId).toBe(getDevPlayer(1).playerId)
    expect(listRooms()).toEqual([])
  })

  it('starts a separate game every time', () => {
    expect(createDevGame().gameId).not.toBe(createDevGame().gameId)
  })
})

describe('findDevOnlyCode', () => {
  let directory: string

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'sj-build-'))
    mkdirSync(join(directory, 'server/node_modules'), { recursive: true })
  })

  afterEach(() => rmSync(directory, { recursive: true }))

  it('reports development-only code in any file of the build', () => {
    const file = join(directory, 'server/index.mjs')
    writeFileSync(file, 'router.post("/api/dev/games", handler)')

    expect(findDevOnlyCode(directory)).toEqual([{ file, marker: '/api/dev/' }])
  })

  it('accepts a clean build and ignores third-party packages', () => {
    writeFileSync(join(directory, 'server/index.mjs'), 'router.post("/api/rooms", handler)')
    writeFileSync(join(directory, 'server/node_modules/vite.mjs'), 'host.endsWith(".localhost")')

    expect(findDevOnlyCode(directory)).toEqual([])
  })
})
