import type { GameAction, GameLogEntry, GameLogPayloads, GameLogType, GameResult, GameSnapshot, GameView } from '~~/types/game'
import type { Room } from '~~/types/room'
import type { PlayerProfile } from '~~/types/player'
import { calculateGameResult, dispatchGameAction, getBuildDrawBuildingIds, useGameEngine } from '~~/app/composables/useGameEngine'
import { createGameView, createPublicActionLog } from '~~/server/utils/playerView'

interface GameRecord {
  snapshot: GameSnapshot
  log: GameLogEntry[]
}

const games = new Map<string, GameRecord>()

function now(): number {
  return Date.now()
}

function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`
}

function cloneSnapshot(snapshot: GameSnapshot): GameSnapshot {
  return {
    ...snapshot,
    players: snapshot.players.map(player => ({
      profile: { ...player.profile },
      hand: [...player.hand],
      buildings: [...player.buildings],
      goods: { ...player.goods }
    })),
    deckState: [...snapshot.deckState],
    discardState: [...snapshot.discardState],
    priceDeck: (snapshot.priceDeck ?? []).map(priceCard => ({ ...priceCard })),
    turnState: {
      ...snapshot.turnState,
      selectedRoles: snapshot.turnState.selectedRoles.map(selectedRole => ({ ...selectedRole })),
      completedPlayerIds: [...snapshot.turnState.completedPlayerIds],
      pendingTrades: snapshot.turnState.pendingTrades.map(trade => ({
        playerId: trade.playerId,
        buildingIds: [...trade.buildingIds]
      }))
    }
  }
}

function cloneLogEntry(entry: GameLogEntry): GameLogEntry {
  // Payloads hold only plain data, so a JSON copy shares no arrays with the stored log.
  return JSON.parse(JSON.stringify(entry)) as GameLogEntry
}

function requireGameRecord(gameId: string): GameRecord {
  const record = games.get(gameId)
  if (!record) {
    throw createError({ statusCode: 404, statusMessage: 'GAME_NOT_FOUND' })
  }

  return record
}

export function createGameForRoom(room: Room): GameSnapshot {
  if (room.players.length !== room.maxPlayers) {
    throw createError({ statusCode: 400, statusMessage: 'GAME_REQUIRES_FOUR_PLAYERS' })
  }

  const timestamp = now()
  const engine = useGameEngine()
  // The seed decides the whole deck order, so it must not be an id the clients know.
  const snapshot = engine.createGame(createId('seed'), room.players.map(roomPlayer => ({
    playerId: roomPlayer.playerId,
    username: roomPlayer.username,
    avatar: roomPlayer.avatar
  })))

  snapshot.gameId = createId('game')
  snapshot.roomId = room.roomId
  snapshot.hostPlayerId = room.hostPlayerId
  snapshot.turnState.governorPlayerId = room.hostPlayerId
  snapshot.turnState.activePlayerId = room.hostPlayerId
  snapshot.updatedAt = timestamp

  games.set(snapshot.gameId, {
    snapshot,
    log: [createLogEntry(snapshot, 'GAME_CREATED', {
      roomId: room.roomId,
      playerIds: room.players.map(player => player.playerId),
      governorPlayerId: room.hostPlayerId
    })]
  })

  return cloneSnapshot(snapshot)
}

export function getGameState(gameId: string, player: PlayerProfile): GameView {
  const record = requireGameRecord(gameId)
  assertGameAccess(record.snapshot, player)
  return createGameView(record.snapshot, player.playerId)
}

export function getGameLog(gameId: string, player: PlayerProfile): GameLogEntry[] {
  const record = requireGameRecord(gameId)
  assertGameAccess(record.snapshot, player)
  return record.log.map(cloneLogEntry)
}

export function getGameResult(gameId: string, player: PlayerProfile): GameResult {
  const record = requireGameRecord(gameId)
  assertGameAccess(record.snapshot, player)
  return calculateGameResult(record.snapshot)
}

export function dispatchGameActionForPlayer(gameId: string, player: PlayerProfile, action: GameAction): GameSnapshot {
  const record = requireGameRecord(gameId)
  assertGameAccess(record.snapshot, player)

  if (action.playerId !== player.playerId) {
    throw createError({ statusCode: 403, statusMessage: 'GAME_ACTION_PLAYER_MISMATCH' })
  }

  try {
    const previous = record.snapshot
    const snapshot = dispatchGameAction(previous, action)
    record.snapshot = {
      ...snapshot,
      gameId: previous.gameId,
      roomId: previous.roomId,
      hostPlayerId: previous.hostPlayerId,
      updatedAt: now()
    }
    record.log.push(createActionLogEntry(record.snapshot, action))
    record.log.push(...createBuildingEffectLogEntries(previous, record.snapshot, action))
    record.log.push(...createTransitionLogEntries(previous, record.snapshot))
    games.set(gameId, record)
    return cloneSnapshot(record.snapshot)
  }
  catch (error) {
    if (error instanceof Error && error.message === 'ILLEGAL_ACTION') {
      throw createError({ statusCode: 409, statusMessage: 'ILLEGAL_ACTION' })
    }

    throw error
  }
}

export function assertGameAccess(snapshot: GameSnapshot, player: PlayerProfile): void {
  if (!snapshot.players.some(gamePlayer => gamePlayer.profile.playerId === player.playerId)) {
    throw createError({ statusCode: 403, statusMessage: 'GAME_ACCESS_DENIED' })
  }
}

function createActionLogEntry(snapshot: GameSnapshot, action: GameAction): GameLogEntry {
  const { type, payload } = createPublicActionLog(action)
  return { id: createId('log'), gameId: snapshot.gameId, type, createdAt: snapshot.updatedAt, payload } as GameLogEntry
}

function createLogEntry<Type extends GameLogType>(snapshot: GameSnapshot, type: Type, payload: GameLogPayloads[Type]): GameLogEntry {
  return { id: createId('log'), gameId: snapshot.gameId, type, createdAt: snapshot.updatedAt, payload } as GameLogEntry
}

/**
 * Cards drawn because of the acting player's buildings, one entry per building, in drawing order.
 *
 * @param previous The game before the action.
 * @param next The game after the action.
 * @param action The action that was just applied.
 * @returns The entries to append after the action's own entry; empty when no building drew.
 */
export function createBuildingEffectLogEntries(previous: GameSnapshot, next: GameSnapshot, action: GameAction): GameLogEntry[] {
  if (action.type !== 'BUILD') {
    return []
  }

  return getBuildDrawBuildingIds(previous, action)
    .map(buildingId => createLogEntry(next, 'BUILDING_DRAW', { playerId: action.playerId, buildingId, count: 1 }))
}

/**
 * Phase-level events that happen as a side effect of an action (trade settlement, new round, game end).
 *
 * @param previous The game before the action.
 * @param next The game after the action.
 * @returns The entries to append after the action's own entry; empty when no phase-level event happened.
 */
export function createTransitionLogEntries(previous: GameSnapshot, next: GameSnapshot): GameLogEntry[] {
  const entries: GameLogEntry[] = []

  if (previous.turnState.selectedRole === 'Trader' && next.turnState.selectedRole !== 'Trader') {
    const gains = next.players.flatMap((player) => {
      const before = previous.players.find(candidate => candidate.profile.playerId === player.profile.playerId)
      const count = player.hand.length - (before?.hand.length ?? player.hand.length)
      return count > 0 ? [{ playerId: player.profile.playerId, count }] : []
    })
    entries.push(createLogEntry(next, 'TRADE_SETTLED', { gains }))
  }

  if (next.phase === 'GAME_END' && previous.phase !== 'GAME_END') {
    entries.push(createLogEntry(next, 'GAME_END', { winnerPlayerId: next.winner }))
  }
  else if (next.turnState.round > previous.turnState.round) {
    entries.push(createLogEntry(next, 'ROUND_START', { round: next.turnState.round, governorPlayerId: next.turnState.governorPlayerId }))
  }

  return entries
}

/**
 * Whether the game has reached final scoring. Its room stays `playing` afterwards,
 * so the lobby uses this to tell finished games apart.
 *
 * @param gameId The game to check; an unknown game counts as not over.
 * @returns True once the game is in `GAME_END`.
 */
export function isGameOver(gameId: string): boolean {
  return games.get(gameId)?.snapshot.phase === 'GAME_END'
}

export function endGameForTest(gameId: string): void {
  const record = requireGameRecord(gameId)
  record.snapshot = { ...record.snapshot, phase: 'GAME_END' }
}

export function clearGameStoreForTest(): void {
  games.clear()
}
