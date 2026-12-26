/** How full an opponent's hand looks: the exact count is shown beside it, the fan is decoration. */
export type HandFanSize = 'empty' | 'few' | 'some' | 'many'

const FAN_CARD_COUNTS: Record<HandFanSize, number> = {
  empty: 0,
  few: 2,
  some: 3,
  many: 4
}

/**
 * Sorts a hand size into the three fan sizes: 1–3 cards, 4–6 cards, 7 or more.
 *
 * @param handCount The number of cards in the hand.
 * @returns The fan size; `empty` for no cards.
 */
export function getHandFanSize(handCount: number): HandFanSize {
  if (handCount <= 0) {
    return 'empty'
  }

  if (handCount <= 3) {
    return 'few'
  }

  return handCount <= 6 ? 'some' : 'many'
}

/**
 * @param size A fan size from `getHandFanSize`.
 * @returns How many card backs the fan draws.
 */
export function getHandFanCardCount(size: HandFanSize): number {
  return FAN_CARD_COUNTS[size]
}
