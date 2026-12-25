import { useGameEngine } from '~~/app/composables/useGameEngine'
import { createGameView } from '~~/server/utils/playerView'
import type { GameSnapshot, GameView } from '~~/types/game'
import type { PlayerProfile } from '~~/types/player'

export const VIEWER_ID = 'you'

const PROFILES: PlayerProfile[] = [
  { playerId: 'you', username: 'You', avatar: null },
  { playerId: 'alice', username: 'Alice', avatar: null },
  { playerId: 'bob', username: 'Bob', avatar: null },
  { playerId: 'carol', username: 'Carol', avatar: null }
]

/**
 * A freshly started 4-player game (fixed seed) where `you` is governor and picks first.
 */
export function createTableSnapshot(): GameSnapshot {
  const snapshot = useGameEngine().createGame('table-fixture-seed', PROFILES)
  snapshot.gameId = 'game-123'
  snapshot.roomId = 'room-123'
  snapshot.players[0]!.hand = ['smithy', 'market_stand', 'sugar_mill', 'tower']
  return snapshot
}

/**
 * The table as the server sends it to `viewerId`; pass a snapshot to start from a changed game.
 */
export function createTableView(snapshot = createTableSnapshot(), viewerId = VIEWER_ID): GameView {
  return createGameView(snapshot, viewerId)
}
