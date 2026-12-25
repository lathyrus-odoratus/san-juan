import { afterEach, describe, expect, it, vi } from 'vitest'
import { useGameEngine } from '~~/app/composables/useGameEngine'
import buildingsData from '~~/data/cards.buildings.json'
import type { GameSnapshot } from '~~/types/game'
import type { PlayerProfile } from '~~/types/player'

function player(playerId: string): PlayerProfile {
  return {
    playerId,
    username: `player-${playerId}`,
    avatar: null
  }
}

const expansionCardIds = new Set(
  buildingsData.cards.filter(card => card.tags.includes('expansion')).map(card => card.id)
)

function allCards(snapshot: GameSnapshot): string[] {
  return [
    ...snapshot.deckState,
    ...snapshot.players.flatMap(gamePlayer => [...gamePlayer.hand, ...gamePlayer.buildings])
  ]
}

const players = [player('p1'), player('p2'), player('p3'), player('p4')]

describe('useGameEngine.createGame', () => {
  it('creates deterministic initial snapshots with the same seed', () => {
    const first = useGameEngine().createGame('seed-a', players)
    const second = useGameEngine().createGame('seed-a', players)

    expect(first.gameId).toBe(second.gameId)
    expect(first.players.map(gamePlayer => gamePlayer.hand)).toEqual(
      second.players.map(gamePlayer => gamePlayer.hand)
    )
    expect(first.deckState).toEqual(second.deckState)
  })

  it('creates different deck order for different seeds', () => {
    const first = useGameEngine().createGame('seed-a', players)
    const second = useGameEngine().createGame('seed-b', players)

    expect(first.deckState).not.toEqual(second.deckState)
  })

  it('requires exactly four players', () => {
    expect(() => useGameEngine().createGame('seed', players.slice(0, 3))).toThrow('GAME_REQUIRES_FOUR_PLAYERS')
    expect(() => useGameEngine().createGame('seed', [...players, player('p5')])).toThrow('GAME_REQUIRES_FOUR_PLAYERS')
  })

  it('initializes players with one Indigo Plant, four hand cards, and empty goods', () => {
    const snapshot = useGameEngine().createGame('seed', players)

    for (const gamePlayer of snapshot.players) {
      expect(gamePlayer.buildings).toEqual(['indigo_plant'])
      expect(gamePlayer.goods).toEqual({ indigo_plant: null })
      expect(gamePlayer.hand).toHaveLength(4)
    }
  })

  it('removes starting buildings and dealt cards from the deck', () => {
    const snapshot = useGameEngine().createGame('seed', players)

    expect(snapshot.deckState).toHaveLength(90)
    expect(snapshot.players.flatMap(gamePlayer => gamePlayer.hand)).toHaveLength(16)
  })
})

describe('expansion switch', () => {
  afterEach(() => {
    vi.doUnmock('~~/data/rules.config.json')
    vi.resetModules()
  })

  it('deals only the 110 base game cards while the expansion is off', () => {
    const cards = allCards(useGameEngine().createGame('seed', players))

    expect(cards).toHaveLength(110)
    expect(cards.filter(cardId => expansionCardIds.has(cardId))).toEqual([])
  })

  it('adds the 30 expansion cards when the expansion is on', async () => {
    vi.resetModules()
    vi.doMock('~~/data/rules.config.json', async (importOriginal) => {
      const original = await importOriginal<{ default: Record<string, unknown> }>()
      return { default: { ...original.default, expansionEnabled: true } }
    })
    const { useGameEngine: useExpansionEngine } = await import('~~/app/composables/useGameEngine')

    const cards = allCards(useExpansionEngine().createGame('seed', players))

    expect(cards).toHaveLength(140)
    expect(cards.filter(cardId => expansionCardIds.has(cardId))).toHaveLength(30)
  })
})
