import { startGameForRoom } from '~~/server/utils/gameLifecycle'
import { createRoomForPlayer, joinRoom, setPlayerReady } from '~~/server/utils/roomStore'
import type { Room } from '~~/types/room'
import { DEV_PLAYER_NUMBERS, getDevPlayer } from '../devPlayers'

/**
 * Start a game between the four dev players through the same steps real players take.
 * The room is private so test games never fill the public list.
 *
 * @returns The playing room, hosted by dev player 1.
 */
export function createDevGame(): Room {
  const [hostNumber, ...guestNumbers] = DEV_PLAYER_NUMBERS
  const host = getDevPlayer(hostNumber)
  const { roomId } = createRoomForPlayer(host, { visibility: 'private' })

  for (const guest of guestNumbers.map(getDevPlayer)) {
    joinRoom(roomId, guest)
    setPlayerReady(roomId, guest, { isReady: true })
  }

  return startGameForRoom(roomId, host)
}
