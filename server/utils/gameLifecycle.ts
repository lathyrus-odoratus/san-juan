import type { PlayerProfile } from '~~/types/player'
import type { Room } from '~~/types/room'
import { createGameForRoom, isGameOver } from '~~/server/utils/gameStore'
import { assignRoomGame, listRoomsForPlayer, startRoom } from '~~/server/utils/roomStore'

export function startGameForRoom(roomIdOrCode: string, host: PlayerProfile): Room {
  const startedRoom = startRoom(roomIdOrCode, host)
  const game = createGameForRoom(startedRoom)
  return assignRoomGame(startedRoom.roomId, game.gameId)
}

/**
 * Rooms the player can go back to from the lobby, public or private: still open, and
 * any game in them not yet over.
 *
 * @param player The signed-in player.
 * @returns Waiting rooms to rejoin and games in progress to return to, newest first.
 */
export function listReturnableRooms(player: PlayerProfile): Room[] {
  return listRoomsForPlayer(player.playerId)
    .filter(room => room.gameId === null || !isGameOver(room.gameId))
}
