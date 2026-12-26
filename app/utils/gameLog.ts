import type { GameLogEntry } from '~~/types/game'
import type { PlayerProfile } from '~~/types/player'
import { getBuildingName, ROLE_NAMES_ZH } from '~~/app/utils/gameLabels'

interface LogPlayer {
  profile: PlayerProfile
}

/**
 * Turns one game log entry into the sentence shown in the table guide.
 *
 * @param entry A log entry from the server.
 * @param players The game's players, used to turn player ids into names.
 * @returns The sentence, or null for a log type this client does not know, so it can be left out.
 */
export function formatLogEntry(entry: GameLogEntry, players: readonly LogPlayer[]): string | null {
  const name = (playerId: string): string =>
    players.find(player => player.profile.playerId === playerId)?.profile.username ?? playerId

  switch (entry.type) {
    case 'GAME_CREATED':
      return `遊戲開始，總督：${name(entry.payload.governorPlayerId)}`
    case 'SELECT_ROLE':
      return `${name(entry.payload.playerId)} 選擇了${ROLE_NAMES_ZH[entry.payload.role]}`
    case 'SKIP_ACTION':
      return `${name(entry.payload.playerId)} 跳過`
    case 'PROSPECT':
      return `${name(entry.payload.playerId)} 抽了 1 張牌`
    case 'BUILD':
      return `${name(entry.payload.playerId)} 建造了 ${getBuildingName(entry.payload.cardId)}（支付 ${entry.payload.paymentCount} 張）`
    case 'PRODUCE':
      return entry.payload.buildingIds.length === 0
        ? `${name(entry.payload.playerId)} 沒有生產`
        : `${name(entry.payload.playerId)} 生產了 ${entry.payload.buildingIds.length} 個貨物：${entry.payload.buildingIds.map(getBuildingName).join('、')}`
    case 'TRADE':
      return entry.payload.buildingIds.length === 0
        ? `${name(entry.payload.playerId)} 沒有賣貨物`
        : `${name(entry.payload.playerId)} 賣出 ${entry.payload.buildingIds.length} 個貨物：${entry.payload.buildingIds.map(getBuildingName).join('、')}`
    case 'COUNCIL':
      return `${name(entry.payload.playerId)} 從 ${entry.payload.keptCount + entry.payload.discardedCount} 張中保留 ${entry.payload.keptCount} 張`
    case 'DISCARD':
      return `${name(entry.payload.playerId)} 超過手牌上限，棄了 ${entry.payload.discardedCount} 張`
    case 'BUILDING_DRAW':
      return `${name(entry.payload.playerId)} 的 ${getBuildingName(entry.payload.buildingId)} 發動，抽了 ${entry.payload.count} 張牌`
    case 'TRADE_SETTLED':
      return entry.payload.gains.length === 0
        ? '貿易結算：沒有人賣出貨物'
        : `貿易結算：${entry.payload.gains.map(gain => `${name(gain.playerId)} +${gain.count}`).join('、')} 張`
    case 'GAME_END':
      return `遊戲結束，勝者：${entry.payload.winnerPlayerId ? name(entry.payload.winnerPlayerId) : '無'}`
    case 'ROUND_START':
      return `第 ${entry.payload.round} 回合開始，總督：${name(entry.payload.governorPlayerId)}`
    default:
      return null
  }
}
