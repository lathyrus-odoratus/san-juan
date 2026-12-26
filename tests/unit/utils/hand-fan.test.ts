import { describe, expect, it } from 'vitest'
import { getHandFanCardCount, getHandFanSize } from '~~/app/utils/handFan'

describe('getHandFanSize', () => {
  it.each([
    [0, 'empty'],
    [1, 'few'],
    [3, 'few'],
    [4, 'some'],
    [6, 'some'],
    [7, 'many'],
    [12, 'many']
  ] as const)('puts a hand of %i cards in the %s fan', (handCount, size) => {
    expect(getHandFanSize(handCount)).toBe(size)
  })
})

describe('getHandFanCardCount', () => {
  it.each([
    ['empty', 0],
    ['few', 2],
    ['some', 3],
    ['many', 4]
  ] as const)('draws the %s fan with %i card backs', (size, backs) => {
    expect(getHandFanCardCount(size)).toBe(backs)
  })
})
