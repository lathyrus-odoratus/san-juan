import type { GameAction, GameLogPayloads, GameSnapshot, GameView } from '~~/types/game'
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
 * An action as every player may read it in the game log, keyed by the action's type.
 */
export type PublicActionLog = {
  [Type in GameAction['type']]: { type: Type; payload: GameLogPayloads[Type] }
}[GameAction['type']]

/**
 * The part of an action every player may read in the game log: hidden cards become counts.
 *
 * @param action The action that was just applied.
 * @returns The log type and its public payload; it shares no references with the action.
 */
export function createPublicActionLog(action: GameAction): PublicActionLog {
  switch (action.type) {
    case 'BUILD':
      return { type: action.type, payload: { playerId: action.playerId, cardId: action.cardId, paymentCount: action.payment.length } }
    case 'COUNCIL':
      return {
        type: action.type,
        payload: {
          playerId: action.playerId,
          keptCount: action.keptCardIds.length,
          discardedCount: action.discardedCardIds.length
        }
      }
    case 'DISCARD':
      return { type: action.type, payload: { playerId: action.playerId, discardedCount: action.cardIds.length } }
    case 'SELECT_ROLE':
      return { type: action.type, payload: { playerId: action.playerId, role: action.role } }
    case 'PRODUCE':
      return { type: action.type, payload: { playerId: action.playerId, buildingIds: [...action.buildingIds] } }
    case 'TRADE':
      return { type: action.type, payload: { playerId: action.playerId, buildingIds: [...action.buildingIds] } }
    case 'SKIP_ACTION':
      return { type: action.type, payload: { playerId: action.playerId } }
    case 'PROSPECT':
      return { type: action.type, payload: { playerId: action.playerId } }
  }
}
