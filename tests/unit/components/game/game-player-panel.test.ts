import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import GamePlayerPanel from '~~/app/components/game/GamePlayerPanel.vue'
import type { PlayerView } from '~~/types/game'

function opponent(handCount: number): PlayerView {
  return {
    profile: { playerId: 'alice', username: 'Alice', avatar: null },
    handCount,
    buildings: ['indigo_plant'],
    goods: { indigo_plant: false }
  }
}

function mountPanel(handCount: number) {
  return mount(GamePlayerPanel, {
    props: { player: opponent(handCount), isGovernor: false, isActive: false, selectedRole: null, showDetails: false }
  })
}

describe('GamePlayerPanel hand', () => {
  it.each([
    [2, 'few', 2],
    [5, 'some', 3],
    [9, 'many', 4]
  ])('shows the exact count of %i beside a %s fan of %i card backs', (handCount, size, backs) => {
    const cards = mountPanel(handCount).get('[aria-label="其他玩家手牌張數"]')

    expect(cards.text()).toBe(String(handCount))
    expect(cards.get('.hand-fan').attributes('data-fan-size')).toBe(size)
    expect(cards.findAll('.hand-fan__card')).toHaveLength(backs)
  })

  it('shows 0 and no card backs for an empty hand', () => {
    const cards = mountPanel(0).get('[aria-label="其他玩家手牌張數"]')

    expect(cards.text()).toBe('0')
    expect(cards.findAll('.hand-fan__card')).toHaveLength(0)
  })
})
