import { describe, expect, it } from 'vitest'
import { getJoinRoomErrorMessage, getRoomEntryPath, normalizeRoomCode } from '~~/app/utils/roomCode'

describe('normalizeRoomCode', () => {
  it('drops surrounding spaces and upper-cases the code', () => {
    expect(normalizeRoomCode('  abc23x \n')).toBe('ABC23X')
  })
})

describe('getJoinRoomErrorMessage', () => {
  it.each([
    ['ROOM_NOT_FOUND', '找不到這個房間碼的房間'],
    ['ROOM_FULL', '房間已滿'],
    ['ROOM_NOT_JOINABLE', '這個房間已經開始遊戲']
  ])('explains %s', (statusMessage, sentence) => {
    expect(getJoinRoomErrorMessage({ statusCode: 409, statusMessage })).toBe(sentence)
  })

  it('reads the reason from the response body when the status text is missing', () => {
    expect(getJoinRoomErrorMessage({ statusCode: 409, data: { statusMessage: 'ROOM_FULL' } })).toBe('房間已滿')
  })

  it('falls back to a general sentence for other failures', () => {
    expect(getJoinRoomErrorMessage(new Error('network down'))).toBe('加入房間失敗，請稍後再試')
  })
})

describe('getRoomEntryPath', () => {
  it('sends a player to the waiting room before the game starts', () => {
    expect(getRoomEntryPath({ roomId: 'room_1', status: 'waiting', gameId: null })).toBe('/room/room_1')
  })

  it('sends a player to the table once the game has started', () => {
    expect(getRoomEntryPath({ roomId: 'room_1', status: 'playing', gameId: 'game_1' })).toBe('/game/game_1')
  })
})
