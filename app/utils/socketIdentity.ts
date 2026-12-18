import { watch } from 'vue'
import type { WatchStopHandle } from 'vue'
import type { PlayerProfile } from '~~/types/player'

/** Who the server would see in a socket handshake; null when signed out. */
export function socketIdentity(player: PlayerProfile | null): string | null {
  return player ? `${player.playerId}:${player.username}` : null
}

/**
 * The server reads who the player is once, from the session cookie when the socket connects.
 * When the signed-in player changes (logout, nickname login, resume), forget the previous
 * player's room and drop the connection, so the next room or game action reconnects as the
 * new player.
 *
 * @param getPlayer Reads the signed-in player.
 * @param socket The shared game socket.
 * @param resetRoomState Clears the room, chat and errors of the previous player.
 * @returns Stops watching.
 */
export function resetSocketOnPlayerChange(
  getPlayer: () => PlayerProfile | null,
  socket: { disconnect: () => unknown },
  resetRoomState: () => void
): WatchStopHandle {
  return watch(() => socketIdentity(getPlayer()), (identity, previousIdentity) => {
    if (identity !== previousIdentity) {
      resetRoomState()
      socket.disconnect()
    }
  })
}
