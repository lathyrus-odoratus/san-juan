import { describe, expect, it } from 'vitest'
import { dispatchGameAction } from '~~/app/composables/useGameEngine'
import { createBuildingEffectLogEntries, createTransitionLogEntries } from '~~/server/utils/gameStore'
import type { GameAction, GameSnapshot } from '~~/types/game'
import { createActionState, hostState } from '../engine/roles/roleActionTestUtils'

function skipAll(state: GameSnapshot, playerIds: string[]): GameSnapshot {
  return playerIds.reduce((snapshot, playerId) => dispatchGameAction(snapshot, { type: 'SKIP_ACTION', playerId }), state)
}

describe('phase-level log entries', () => {
  it('records how many cards each seller drew when the trade settles', () => {
    const state = createActionState('Trader')
    const host = hostState(state)
    host.buildings = ['indigo_plant', 'sugar_mill']
    host.goods = { indigo_plant: 'chapel', sugar_mill: 'statue' }
    const beforeLastTrade = skipAll(
      dispatchGameAction(state, { type: 'TRADE', playerId: 'host', buildingIds: ['indigo_plant', 'sugar_mill'] }),
      ['p1', 'p2']
    )
    const settled = dispatchGameAction(beforeLastTrade, { type: 'SKIP_ACTION', playerId: 'p3' })

    // The fixed price card pays 1 for indigo and 2 for sugar.
    expect(createTransitionLogEntries(beforeLastTrade, settled)).toEqual([
      expect.objectContaining({ type: 'TRADE_SETTLED', payload: { gains: [{ playerId: 'host', count: 3 }] } })
    ])
  })

  it('records a trade settlement with no gains when nobody sold', () => {
    const beforeLastTrade = skipAll(createActionState('Trader'), ['host', 'p1', 'p2'])
    const settled = dispatchGameAction(beforeLastTrade, { type: 'SKIP_ACTION', playerId: 'p3' })

    expect(createTransitionLogEntries(beforeLastTrade, settled)).toEqual([
      expect.objectContaining({ type: 'TRADE_SETTLED', payload: { gains: [] } })
    ])
  })

  it('records the new round and its governor after the last role of the round', () => {
    const state = createActionState('Builder')
    state.turnState.selectedRoles = [
      { role: 'Producer', playerId: 'host' },
      { role: 'Trader', playerId: 'p1' },
      { role: 'Councillor', playerId: 'p2' },
      { role: 'Builder', playerId: 'p3' }
    ]
    state.turnState.activePlayerId = 'p3'
    state.turnState.actionPlayerId = 'p3'
    const beforeLastAction = skipAll(state, ['p3', 'host', 'p1'])
    const nextRound = dispatchGameAction(beforeLastAction, { type: 'SKIP_ACTION', playerId: 'p2' })

    expect(nextRound.turnState.round).toBe(2)
    expect(createTransitionLogEntries(beforeLastAction, nextRound)).toEqual([
      expect.objectContaining({ type: 'ROUND_START', payload: { round: 2, governorPlayerId: 'p1' } })
    ])
  })

  it('records the winner, and no new round, when the Builder phase ends the game', () => {
    const state = createActionState('Builder')
    const host = hostState(state)
    host.buildings = Array.from({ length: 11 }, () => 'indigo_plant')
    host.hand = ['smithy']
    const beforeLastBuilder = skipAll(
      dispatchGameAction(state, { type: 'BUILD', playerId: 'host', cardId: 'smithy', payment: [] }),
      ['p1', 'p2']
    )
    const ended = dispatchGameAction(beforeLastBuilder, { type: 'SKIP_ACTION', playerId: 'p3' })

    expect(ended.phase).toBe('GAME_END')
    expect(createTransitionLogEntries(beforeLastBuilder, ended)).toEqual([
      expect.objectContaining({ type: 'GAME_END', payload: { winnerPlayerId: 'host' } })
    ])
  })
})

describe('building effect log entries', () => {
  it('records the Carpenter draw, then the Poor House draw, after a build', () => {
    const state = createActionState('Builder')
    const host = hostState(state)
    host.buildings = ['indigo_plant', 'carpenter', 'poor_house']
    host.hand = ['smithy']
    const action: GameAction = { type: 'BUILD', playerId: 'host', cardId: 'smithy', payment: [] }
    const built = dispatchGameAction(state, action)

    expect(createBuildingEffectLogEntries(state, built, action)).toEqual([
      expect.objectContaining({ type: 'BUILDING_DRAW', payload: { playerId: 'host', buildingId: 'carpenter', count: 1 } }),
      expect.objectContaining({ type: 'BUILDING_DRAW', payload: { playerId: 'host', buildingId: 'poor_house', count: 1 } })
    ])
  })

  it('records nothing for a build no building draws for', () => {
    const state = createActionState('Builder')
    const host = hostState(state)
    host.buildings = ['indigo_plant', 'carpenter']
    host.hand = ['sugar_mill', 'chapel', 'statue', 'tower']
    const action: GameAction = { type: 'BUILD', playerId: 'host', cardId: 'sugar_mill', payment: ['chapel'] }

    expect(createBuildingEffectLogEntries(state, dispatchGameAction(state, action), action)).toEqual([])
  })

  it('records nothing when the owner skips building', () => {
    const state = createActionState('Builder')
    const host = hostState(state)
    host.buildings = ['indigo_plant', 'poor_house']
    host.hand = []
    const action: GameAction = { type: 'SKIP_ACTION', playerId: 'host' }

    expect(createBuildingEffectLogEntries(state, dispatchGameAction(state, action), action)).toEqual([])
  })
})
