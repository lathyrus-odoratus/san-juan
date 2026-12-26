import { describe, expect, it } from 'vitest'
import { canDispatchGameAction, dispatchGameAction } from '~~/app/composables/useGameEngine'
import type { GameSnapshot } from '~~/types/game'
import { createActionState, hostState, playerState } from './roles/roleActionTestUtils'

/**
 * A Builder phase opened by the governor (`host`) as the first role of the round,
 * so `p1`, `p2` and `p3` have not chosen a role yet.
 */
function createOpeningBuilderPhase(): GameSnapshot {
  const state = createActionState('Builder')
  for (const player of state.players) {
    player.hand = []
  }
  return state
}

function productionBuildings(count: number, cardId = 'indigo_plant'): string[] {
  return Array.from({ length: count }, () => cardId)
}

function skip(state: GameSnapshot, playerId: string): GameSnapshot {
  return dispatchGameAction(state, { type: 'SKIP_ACTION', playerId })
}

describe('game end transition', () => {
  it('enters GAME_END right after a Builder phase that is the last role of the round', () => {
    const state = createActionState('Builder')
    state.players[0]!.buildings = Array.from({ length: 12 }, (_, index) => index === 0 ? 'indigo_plant' : index === 1 ? 'hero' : `building-${index}`)
    state.players[0]!.hand = []
    state.turnState.selectedRole = 'Builder'
    state.turnState.selectedRoles = [
      { role: 'Builder', playerId: 'host' },
      { role: 'Producer', playerId: 'p1' },
      { role: 'Trader', playerId: 'p2' },
      { role: 'Councillor', playerId: 'p3' }
    ]
    state.turnState.actionPlayerId = 'host'
    state.turnState.activePlayerId = 'host'
    state.turnState.completedPlayerIds = ['p1', 'p2', 'p3']

    const nextState = dispatchGameAction(state, { type: 'SKIP_ACTION', playerId: 'host' })

    expect(nextState.phase).toBe('GAME_END')
    expect(nextState.winner).toBe('host')
  })

  it('ends the game after the Builder phase even when other players have not chosen a role', () => {
    const state = createOpeningBuilderPhase()
    const host = hostState(state)
    host.buildings = productionBuildings(11)
    host.hand = ['smithy']

    let snapshot = dispatchGameAction(state, { type: 'BUILD', playerId: 'host', cardId: 'smithy', payment: [] })
    snapshot = skip(snapshot, 'p1')
    snapshot = skip(snapshot, 'p2')
    snapshot = skip(snapshot, 'p3')

    expect(hostState(snapshot).buildings).toHaveLength(12)
    expect(snapshot.phase).toBe('GAME_END')
    expect(snapshot.turnState.round).toBe(state.turnState.round)
    expect(snapshot.turnState.governorPlayerId).toBe(state.turnState.governorPlayerId)
    expect(snapshot.turnState.selectedRole).toBeNull()
    expect(snapshot.winner).toBe('host')
    expect(canDispatchGameAction(snapshot, { type: 'SELECT_ROLE', playerId: 'p1', role: 'Producer' })).toBe(false)
  })

  it('lets later players finish the same Builder phase after the 12th building is built', () => {
    const state = createOpeningBuilderPhase()
    hostState(state).buildings = productionBuildings(11)
    hostState(state).hand = ['smithy']
    playerState(state, 'p1').hand = ['sugar_mill', 'well', 'crane']

    let snapshot = dispatchGameAction(state, { type: 'BUILD', playerId: 'host', cardId: 'smithy', payment: [] })

    expect(snapshot.phase).toBe('ROUND_ACTION_RESOLUTION')
    expect(snapshot.turnState.selectedRole).toBe('Builder')
    expect(snapshot.turnState.actionPlayerId).toBe('p1')

    snapshot = dispatchGameAction(snapshot, { type: 'BUILD', playerId: 'p1', cardId: 'sugar_mill', payment: ['well', 'crane'] })

    expect(playerState(snapshot, 'p1').buildings).toEqual(['indigo_plant', 'sugar_mill'])
    expect(snapshot.phase).toBe('ROUND_ACTION_RESOLUTION')
    expect(snapshot.turnState.actionPlayerId).toBe('p2')

    snapshot = skip(snapshot, 'p2')
    expect(snapshot.phase).toBe('ROUND_ACTION_RESOLUTION')
    expect(snapshot.turnState.actionPlayerId).toBe('p3')

    snapshot = skip(snapshot, 'p3')
    expect(snapshot.phase).toBe('GAME_END')
  })

  it('ends the game when the last player in the Builder phase builds the 12th building', () => {
    const state = createOpeningBuilderPhase()
    const lastPlayer = playerState(state, 'p3')
    lastPlayer.buildings = productionBuildings(11)
    lastPlayer.hand = ['smithy', 'well']

    let snapshot = skip(state, 'host')
    snapshot = skip(snapshot, 'p1')
    snapshot = skip(snapshot, 'p2')
    expect(snapshot.phase).toBe('ROUND_ACTION_RESOLUTION')

    snapshot = dispatchGameAction(snapshot, { type: 'BUILD', playerId: 'p3', cardId: 'smithy', payment: ['well'] })

    expect(playerState(snapshot, 'p3').buildings).toHaveLength(12)
    expect(snapshot.phase).toBe('GAME_END')
    expect(snapshot.winner).toBe('p3')
  })

  it('passes role selection to the next player when nobody reaches 12 buildings', () => {
    const state = createOpeningBuilderPhase()
    hostState(state).buildings = productionBuildings(10)
    hostState(state).hand = ['smithy']

    let snapshot = dispatchGameAction(state, { type: 'BUILD', playerId: 'host', cardId: 'smithy', payment: [] })
    snapshot = skip(snapshot, 'p1')
    snapshot = skip(snapshot, 'p2')
    snapshot = skip(snapshot, 'p3')

    expect(hostState(snapshot).buildings).toHaveLength(11)
    expect(snapshot.phase).toBe('ROUND_ROLE_SELECTION')
    expect(snapshot.turnState.activePlayerId).toBe('p1')
    expect(snapshot.turnState.selectedRoles).toEqual([{ role: 'Builder', playerId: 'host' }])
    expect(snapshot.winner).toBeNull()
  })

  it('does not end the game in a phase other than Builder', () => {
    const state = createActionState('Prospector')
    hostState(state).buildings = productionBuildings(12)

    const snapshot = dispatchGameAction(state, { type: 'PROSPECT', playerId: 'host' })

    expect(snapshot.phase).toBe('ROUND_ROLE_SELECTION')
    expect(snapshot.turnState.activePlayerId).toBe('p1')
  })

  it('scores the game without a hand limit discard when it ends', () => {
    const state = createOpeningBuilderPhase()
    hostState(state).buildings = productionBuildings(11)
    hostState(state).hand = ['smithy']
    playerState(state, 'p2').hand = ['well', 'crane', 'tower', 'archive', 'chapel', 'statue', 'library', 'hero']

    let snapshot = dispatchGameAction(state, { type: 'BUILD', playerId: 'host', cardId: 'smithy', payment: [] })
    snapshot = skip(snapshot, 'p1')
    snapshot = skip(snapshot, 'p2')
    snapshot = skip(snapshot, 'p3')

    expect(snapshot.phase).toBe('GAME_END')
    expect(playerState(snapshot, 'p2').hand).toHaveLength(8)
  })

  it('lets the score decide when two players reach 12 buildings in the same Builder phase', () => {
    const state = createOpeningBuilderPhase()
    hostState(state).buildings = productionBuildings(11)
    hostState(state).hand = ['smithy']
    const p1 = playerState(state, 'p1')
    p1.buildings = productionBuildings(11, 'silver_smelter')
    p1.hand = ['gold_mine', 'well']

    let snapshot = dispatchGameAction(state, { type: 'BUILD', playerId: 'host', cardId: 'smithy', payment: [] })
    snapshot = dispatchGameAction(snapshot, { type: 'BUILD', playerId: 'p1', cardId: 'gold_mine', payment: ['well'] })
    snapshot = skip(snapshot, 'p2')
    snapshot = skip(snapshot, 'p3')

    expect(hostState(snapshot).buildings).toHaveLength(12)
    expect(playerState(snapshot, 'p1').buildings).toHaveLength(12)
    expect(snapshot.phase).toBe('GAME_END')
    expect(snapshot.winner).toBe('p1')
  })
})
