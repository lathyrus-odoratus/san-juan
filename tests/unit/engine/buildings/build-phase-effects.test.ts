import { describe, expect, it } from 'vitest'
import { dispatchGameAction } from '~~/app/composables/useGameEngine'
import type { GameAction, GameSnapshot } from '~~/types/game'
import { createActionState, hostState, playerState } from '../roles/roleActionTestUtils'

type BuildAction = Extract<GameAction, { type: 'BUILD' }>

/**
 * A Builder phase where `playerId` acts next. `host` chose the Builder role, so only `host` has the privilege.
 */
function builderState(playerId: string, buildings: string[], hand: string[]): GameSnapshot {
  const state = createActionState('Builder')
  state.turnState.actionPlayerId = playerId
  state.turnState.activePlayerId = playerId
  const player = playerState(state, playerId)
  player.buildings = ['indigo_plant', ...buildings]
  player.hand = hand
  return state
}

function build(state: GameSnapshot, action: Omit<BuildAction, 'type'>): GameSnapshot {
  return dispatchGameAction(state, { type: 'BUILD', ...action })
}

describe('Smithy', () => {
  it('lowers the cost of a production building by 1', () => {
    const state = builderState('p1', ['smithy'], ['coffee_roaster', 'chapel', 'statue', 'tower'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'coffee_roaster', payment: ['chapel', 'statue', 'tower'] })

    expect(playerState(snapshot, 'p1').buildings).toContain('coffee_roaster')
  })

  it('gives no discount on a city building', () => {
    const state = builderState('p1', ['smithy'], ['carpenter', 'chapel', 'statue', 'tower'])

    expect(() => build(state, { playerId: 'p1', cardId: 'carpenter', payment: ['chapel', 'statue'] })).toThrow('ILLEGAL_ACTION')
  })
})

describe('Quarry', () => {
  it('lowers the cost of a city building by 1', () => {
    const state = builderState('p1', ['quarry'], ['carpenter', 'chapel', 'statue'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'carpenter', payment: ['chapel', 'statue'] })

    expect(playerState(snapshot, 'p1').buildings).toContain('carpenter')
  })

  it('gives no discount on a production building', () => {
    const state = builderState('p1', ['quarry'], ['sugar_mill', 'chapel', 'statue'])

    expect(() => build(state, { playerId: 'p1', cardId: 'sugar_mill', payment: ['chapel'] })).toThrow('ILLEGAL_ACTION')
  })
})

describe('build discounts with the Builder privilege', () => {
  it('adds the Smithy discount to the privilege', () => {
    const state = builderState('host', ['smithy'], ['tobacco_storage', 'chapel'])

    const snapshot = build(state, { playerId: 'host', cardId: 'tobacco_storage', payment: ['chapel'] })

    expect(hostState(snapshot).buildings).toContain('tobacco_storage')
  })

  it('makes the cost 0, not negative, when the discounts exceed it', () => {
    const state = builderState('host', ['smithy'], ['indigo_plant', 'chapel'])

    expect(() => build(state, { playerId: 'host', cardId: 'indigo_plant', payment: ['chapel'] })).toThrow('ILLEGAL_ACTION')
    expect(hostState(build(state, { playerId: 'host', cardId: 'indigo_plant', payment: [] })).hand).toEqual(['chapel'])
  })
})

describe('Carpenter', () => {
  it('draws 1 card after the owner builds a city building', () => {
    const state = builderState('p1', ['carpenter'], ['smithy', 'chapel', 'statue'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'smithy', payment: ['chapel'] })

    expect(playerState(snapshot, 'p1').hand).toEqual(['statue', 'market_hall'])
  })

  it('draws nothing after the owner builds a production building', () => {
    const state = builderState('p1', ['carpenter'], ['indigo_plant', 'chapel', 'statue'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'indigo_plant', payment: ['chapel'] })

    expect(playerState(snapshot, 'p1').hand).toEqual(['statue'])
  })

  it('draws nothing for itself in the Builder phase it is built', () => {
    const state = builderState('p1', [], ['carpenter', 'chapel', 'statue', 'tower'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'carpenter', payment: ['chapel', 'statue', 'tower'] })

    expect(playerState(snapshot, 'p1').hand).toEqual([])
  })
})

describe('Poor House', () => {
  it('draws 1 card when the owner has 1 card left after building', () => {
    const state = builderState('p1', ['poor_house'], ['indigo_plant', 'chapel', 'statue'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'indigo_plant', payment: ['chapel'] })

    expect(playerState(snapshot, 'p1').hand).toEqual(['statue', 'market_hall'])
  })

  it('draws nothing when the owner has 2 cards left after building', () => {
    const state = builderState('p1', ['poor_house'], ['indigo_plant', 'chapel', 'statue', 'tower'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'indigo_plant', payment: ['chapel'] })

    expect(playerState(snapshot, 'p1').hand).toEqual(['statue', 'tower'])
  })

  it('draws nothing for itself in the Builder phase it is built', () => {
    const state = builderState('p1', [], ['poor_house', 'chapel', 'statue'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'poor_house', payment: ['chapel', 'statue'] })

    expect(playerState(snapshot, 'p1').hand).toEqual([])
  })

  it('draws nothing when the owner skips building', () => {
    const state = builderState('p1', ['poor_house'], [])

    const snapshot = dispatchGameAction(state, { type: 'SKIP_ACTION', playerId: 'p1' })

    expect(playerState(snapshot, 'p1').hand).toEqual([])
  })
})

describe('Carpenter and Poor House together', () => {
  it('checks the Poor House after the Carpenter card, so 0 cards left draws 2', () => {
    const state = builderState('p1', ['carpenter', 'poor_house'], ['smithy', 'chapel'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'smithy', payment: ['chapel'] })

    expect(playerState(snapshot, 'p1').hand).toEqual(['market_hall', 'quarry'])
  })

  it('checks the Poor House after the Carpenter card, so 1 card left draws only the Carpenter card', () => {
    const state = builderState('p1', ['carpenter', 'poor_house'], ['smithy', 'chapel', 'statue'])

    const snapshot = build(state, { playerId: 'p1', cardId: 'smithy', payment: ['chapel'] })

    expect(playerState(snapshot, 'p1').hand).toEqual(['statue', 'market_hall'])
  })
})
