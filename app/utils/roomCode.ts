import type { Room } from '~~/types/room'

const JOIN_ERROR_MESSAGES: Record<string, string> = {
  ROOM_NOT_FOUND: '找不到這個房間碼的房間',
  ROOM_FULL: '房間已滿',
  ROOM_NOT_JOINABLE: '這個房間已經開始遊戲'
}

/**
 * Room codes are shown in upper case; players may type them with spaces or in lower case.
 *
 * @param input What the player typed.
 * @returns The code as the server stores it.
 */
export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase()
}

/**
 * The reason a join failed, in words for the lobby.
 *
 * @param error What the join request threw.
 * @returns A sentence for the known room errors, a general one otherwise.
 */
export function getJoinRoomErrorMessage(error: unknown): string {
  const statusMessage = readStatusMessage(error)
  return (statusMessage && JOIN_ERROR_MESSAGES[statusMessage]) ?? '加入房間失敗，請稍後再試'
}

/**
 * Where a player goes after joining: the table once the game has started, the waiting room before.
 *
 * @param room The room the join returned.
 * @returns The page path.
 */
export function getRoomEntryPath(room: Pick<Room, 'roomId' | 'status' | 'gameId'>): string {
  return room.status === 'playing' && room.gameId ? `/game/${room.gameId}` : `/room/${room.roomId}`
}

function readStatusMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined
  }

  const { statusMessage, data } = error as { statusMessage?: unknown, data?: { statusMessage?: unknown } }
  if (typeof statusMessage === 'string' && statusMessage) {
    return statusMessage
  }

  return typeof data?.statusMessage === 'string' ? data.statusMessage : undefined
}
