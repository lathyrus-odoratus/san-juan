import { requireAuthSession } from '~~/server/utils/authSession'
import { listReturnableRooms } from '~~/server/utils/gameLifecycle'
import type { Room } from '~~/types/room'

/** Rooms the signed-in player can return to, private ones included, for the lobby's "my rooms". */
export default defineEventHandler(async (event): Promise<Room[]> => {
  const player = await requireAuthSession(event)
  return listReturnableRooms(player)
})
