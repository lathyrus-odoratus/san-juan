import type { GameAction, GameSnapshot, GameView } from '~~/types/game'
import { getCouncilCards } from '~~/app/composables/useGameEngine'

/**
 * Cuts the full game down to what one player may see. Fields are listed one by one,
 * so anything added to `GameSnapshot` stays on the server until it is added here.
 *
 * @param snapshot The full game kept by the server.
 * @param viewerId The player the result is sent to.
 * @returns The view to send; it shares no references with the snapshot.
 */
export function createGameView(snapshot: GameSnapshot, viewerId: string): GameView {
  const { turnState } = snapshot
  const viewer = snapshot.players.find(player => player.profile.playerId === viewerId)

  return {
    schemaVersion: snapshot.schemaVersion,
    gameId: snapshot.gameId,
    roomId: snapshot.roomId,
    hostPlayerId: snapshot.hostPlayerId,
    players: snapshot.players.map(player => ({
      profile: { ...player.profile },
      handCount: player.hand.length,
      buildings: [...player.buildings],
      goods: Object.fromEntries(Object.entries(player.goods).map(([slotKey, good]) => [slotKey, good !== null]))
    })),
    hand: [...(viewer?.hand ?? [])],
    councilCards: getCouncilCards(snapshot, viewerId),
    deckCount: snapshot.deckState.length,
    discardCount: snapshot.discardState.length,
    turnState: {
      round: turnState.round,
      governorPlayerId: turnState.governorPlayerId,
      activePlayerId: turnState.activePlayerId,
      actionPlayerId: turnState.actionPlayerId,
      selectedRole: turnState.selectedRole,
      selectedRoles: turnState.selectedRoles.map(selected => ({ ...selected })),
      completedPlayerIds: [...turnState.completedPlayerIds],
      priceCard: turnState.priceCard ? { ...turnState.priceCard } : null,
      pendingTrades: turnState.pendingTrades.map(trade => ({ playerId: trade.playerId, buildingIds: [...trade.buildingIds] }))
    },
    phase: snapshot.phase,
    winner: snapshot.winner,
    updatedAt: snapshot.updatedAt
  }
}

/**
 * The part of an action every player may read in the game log: hidden cards become counts.
 */
export function createPublicActionPayload(action: GameAction): Record<string, unknown> {
  switch (action.type) {
    case 'BUILD':
      return { type: action.type, playerId: action.playerId, cardId: action.cardId, paymentCount: action.payment.length }
    case 'COUNCIL':
      return {
        type: action.type,
        playerId: action.playerId,
        keptCount: action.keptCardIds.length,
        discardedCount: action.discardedCardIds.length
      }
    case 'DISCARD':
      return { type: action.type, playerId: action.playerId, discardedCount: action.cardIds.length }
    case 'SELECT_ROLE':
      return { type: action.type, playerId: action.playerId, role: action.role }
    case 'PRODUCE':
    case 'TRADE':
      return { type: action.type, playerId: action.playerId, buildingIds: [...action.buildingIds] }
    case 'SKIP_ACTION':
    case 'PROSPECT':
      return { type: action.type, playerId: action.playerId }
  }
}
