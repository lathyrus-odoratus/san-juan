import { requireAuthSession } from '~~/server/utils/authSession'
import { leaveRoom } from '~~/server/utils/roomStore'
import { emitPlayerLeft, emitRoomClosed, emitRoomUpdated } from '~~/server/utils/roomSocketEvents'

export default defineEventHandler(async (event) => {
  const player = await requireAuthSession(event)

  const room = leaveRoom(getRouterParam(event, 'roomId') ?? '', player)
  if (room.status === 'closed') {
    // Closing comes first, so the host's other tabs also learn that the room is gone.
    emitRoomClosed(room.roomId)
    emitPlayerLeft(room.roomId, player.playerId)
  }
  else {
    emitPlayerLeft(room.roomId, player.playerId)
    emitRoomUpdated(room)
  }
  return room
})
