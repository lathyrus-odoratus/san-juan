// Core game engine types (state machine, snapshot, actions)

import type { PlayerProfile } from './player'

/**
 * Round-level state machine phases.
 */
export type GamePhase =
  | 'WAITING_PLAYERS'
  | 'ROUND_ROLE_SELECTION'
  | 'ROUND_ACTION_RESOLUTION'
  | 'ROUND_END_CHECK'
  | 'GAME_END'

/**
 * Selectable roles (English names per Glossary).
 */
export type Role =
  | 'Prospector'
  | 'Councillor'
  | 'Trader'
  | 'Builder'
  | 'Producer'

/**
 * Per-player in-game state. Card references are stored by id.
 * `goods` is keyed by building slot: the card id for the first copy,
 * `<cardId>#2`, `#3`, … for further copies of the same production building.
 */
export interface PlayerState {
  profile: PlayerProfile
  hand: string[]
  buildings: string[]
  goods: Record<string, string | null>
}

export interface SelectedRole {
  role: Role
  playerId: string
}

export interface PriceCard {
  indigo: number
  sugar: number
  tobacco: number
  coffee: number
  silver: number
}

export interface PendingTrade {
  playerId: string
  buildingIds: string[]
}

export interface TurnState {
  round: number
  governorPlayerId: string
  activePlayerId: string
  actionPlayerId: string | null
  selectedRole: Role | null
  selectedRoles: SelectedRole[]
  completedPlayerIds: string[]
  priceCard: PriceCard | null
  pendingTrades: PendingTrade[]
}

/**
 * The full game, hidden cards included. Only the server holds it; players receive a `GameView`.
 */
export interface GameSnapshot {
  schemaVersion: number
  gameId: string
  roomId: string
  hostPlayerId: string
  players: PlayerState[]
  deckState: string[]
  discardState: string[]
  /** Unrevealed price cards; the Trader reveals the top one and returns it to the bottom. */
  priceDeck: PriceCard[]
  turnState: TurnState
  phase: GamePhase
  winner: string | null
  updatedAt: number
}

/**
 * One player's public state, as every player in the game sees it.
 * `goods` has the same slot keys as `PlayerState` but only says whether a good is there.
 */
export interface PlayerView {
  profile: PlayerProfile
  handCount: number
  buildings: string[]
  goods: Record<string, boolean>
}

/**
 * The game as one player may see it; the only game state that leaves the server.
 */
export interface GameView {
  schemaVersion: number
  gameId: string
  roomId: string
  hostPlayerId: string
  players: PlayerView[]
  /** The receiving player's own hand. */
  hand: string[]
  /** Cards the receiving player is choosing from as Councillor; empty for everyone else. */
  councilCards: string[]
  deckCount: number
  discardCount: number
  turnState: TurnState
  phase: GamePhase
  winner: string | null
  updatedAt: number
}

/**
 * What a log entry records, keyed by `type`. Only public information: hidden cards are
 * counts, and players are ids. The client turns each one into a sentence.
 */
export interface GameLogPayloads {
  GAME_CREATED: { roomId: string; playerIds: string[]; governorPlayerId: string }
  SELECT_ROLE: { playerId: string; role: Role }
  SKIP_ACTION: { playerId: string }
  PROSPECT: { playerId: string }
  BUILD: { playerId: string; cardId: string; paymentCount: number }
  PRODUCE: { playerId: string; buildingIds: string[] }
  TRADE: { playerId: string; buildingIds: string[] }
  COUNCIL: { playerId: string; keptCount: number; discardedCount: number }
  DISCARD: { playerId: string; discardedCount: number }
  /** A card drawn because of a building the player owns, such as the Carpenter. */
  BUILDING_DRAW: { playerId: string; buildingId: string; count: number }
  /** Cards each player drew for the goods sold; players who sold nothing are left out. */
  TRADE_SETTLED: { gains: { playerId: string; count: number }[] }
  GAME_END: { winnerPlayerId: string | null }
  ROUND_START: { round: number; governorPlayerId: string }
}

export type GameLogType = keyof GameLogPayloads

export type GameLogEntry = {
  [Type in GameLogType]: {
    id: string
    gameId: string
    type: Type
    createdAt: number
    payload: GameLogPayloads[Type]
  }
}[GameLogType]

export interface GameResultPlayer {
  playerId: string
  username: string
  score: number
  isWinner: boolean
}

export interface GameResult {
  gameId: string
  isGameOver: boolean
  winner: string | null
  players: GameResultPlayer[]
}

/**
 * All mutations to a GameSnapshot flow through dispatched actions.
 */
export type GameAction =
  | { type: 'SELECT_ROLE'; playerId: string; role: Role }
  | { type: 'SKIP_ACTION'; playerId: string }
  | { type: 'BUILD'; playerId: string; cardId: string; payment: string[] }
  | { type: 'PRODUCE'; playerId: string; buildingIds: string[] }
  | { type: 'TRADE'; playerId: string; buildingIds: string[] }
  | { type: 'COUNCIL'; playerId: string; keptCardIds: string[]; discardedCardIds: string[] }
  | { type: 'PROSPECT'; playerId: string }
  | { type: 'DISCARD'; playerId: string; cardIds: string[] }

/**
 * Deterministic rule engine, decoupled from UI and persistence.
 */
export interface GameEngine {
  createGame(seed: string, players: PlayerProfile[]): GameSnapshot
  dispatch(action: GameAction): GameSnapshot
  canDispatch(action: GameAction, state: GameSnapshot): boolean
}
