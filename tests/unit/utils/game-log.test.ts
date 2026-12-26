import { describe, expect, it } from 'vitest'
import { formatLogEntry } from '~~/app/utils/gameLog'
import type { GameLogEntry, GameLogPayloads, GameLogType } from '~~/types/game'
import { createTableView } from '../fixtures/gameSnapshot'

const players = createTableView().players

function entry<Type extends GameLogType>(type: Type, payload: GameLogPayloads[Type]): GameLogEntry {
  return { id: 'log_1', gameId: 'game-123', type, createdAt: 1, payload } as GameLogEntry
}

// Each expected sentence is what the server used to send as `message` for the same event.
describe('formatLogEntry', () => {
  it.each([
    ['GAME_CREATED', entry('GAME_CREATED', { roomId: 'room-1', playerIds: ['you', 'alice', 'bob', 'carol'], governorPlayerId: 'alice' }), '遊戲開始，總督：Alice'],
    ['SELECT_ROLE', entry('SELECT_ROLE', { playerId: 'alice', role: 'Builder' }), 'Alice 選擇了建築師'],
    ['SKIP_ACTION', entry('SKIP_ACTION', { playerId: 'bob' }), 'Bob 跳過'],
    ['PROSPECT', entry('PROSPECT', { playerId: 'carol' }), 'Carol 抽了 1 張牌'],
    ['BUILD', entry('BUILD', { playerId: 'you', cardId: 'smithy', paymentCount: 1 }), 'You 建造了 鐵匠廠 Smithy（支付 1 張）'],
    ['PRODUCE', entry('PRODUCE', { playerId: 'alice', buildingIds: ['indigo_plant', 'sugar_mill'] }), 'Alice 生產了 2 個貨物：染料廠 Indigo Plant、糖廠 Sugar Mill'],
    ['PRODUCE with nothing produced', entry('PRODUCE', { playerId: 'alice', buildingIds: [] }), 'Alice 沒有生產'],
    ['TRADE', entry('TRADE', { playerId: 'bob', buildingIds: ['coffee_roaster'] }), 'Bob 賣出 1 個貨物：咖啡廠 Coffee Roaster'],
    ['TRADE with nothing sold', entry('TRADE', { playerId: 'bob', buildingIds: [] }), 'Bob 沒有賣貨物'],
    ['COUNCIL', entry('COUNCIL', { playerId: 'carol', keptCount: 1, discardedCount: 4 }), 'Carol 從 5 張中保留 1 張'],
    ['DISCARD', entry('DISCARD', { playerId: 'you', discardedCount: 2 }), 'You 超過手牌上限，棄了 2 張'],
    ['TRADE_SETTLED', entry('TRADE_SETTLED', { gains: [{ playerId: 'alice', count: 2 }, { playerId: 'bob', count: 1 }] }), '貿易結算：Alice +2、Bob +1 張'],
    ['TRADE_SETTLED with nothing sold', entry('TRADE_SETTLED', { gains: [] }), '貿易結算：沒有人賣出貨物'],
    ['GAME_END', entry('GAME_END', { winnerPlayerId: 'carol' }), '遊戲結束，勝者：Carol'],
    ['ROUND_START', entry('ROUND_START', { round: 2, governorPlayerId: 'bob' }), '第 2 回合開始，總督：Bob']
  ])('writes %s the same way the server used to', (_label, logEntry, sentence) => {
    expect(formatLogEntry(logEntry, players)).toBe(sentence)
  })

  it('writes BUILDING_DRAW with the owner and the building that drew', () => {
    const logEntry = entry('BUILDING_DRAW', { playerId: 'alice', buildingId: 'carpenter', count: 1 })

    expect(formatLogEntry(logEntry, players)).toBe('Alice 的 木匠廠 Carpenter 發動，抽了 1 張牌')
  })
})
