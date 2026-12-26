import type { Socket } from 'socket.io-client'

/** The parts of the game socket the connection watcher uses. */
export type ConnectionSocket = Pick<Socket, 'connected' | 'on' | 'off' | 'connect' | 'disconnect'>

/** Drops shorter than this do not show the disconnect overlay, so a brief glitch does not flash it. */
export const DISCONNECT_GRACE_MS = 1500

/**
 * Reports whether the socket has been disconnected for longer than `graceMs`.
 *
 * @param socket The game socket.
 * @param onChange Called with true once the socket has been down for `graceMs`, and with false when it connects again.
 * @param graceMs How long a drop may last before it counts.
 * @returns A function that stops watching.
 */
export function watchSocketConnection(socket: ConnectionSocket, onChange: (isDisconnected: boolean) => void, graceMs = DISCONNECT_GRACE_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null

  function clearTimer(): void {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  function handleDisconnect(): void {
    if (timer) {
      return
    }

    timer = setTimeout(() => {
      timer = null
      if (!socket.connected) {
        onChange(true)
      }
    }, graceMs)
  }

  function handleConnect(): void {
    clearTimer()
    onChange(false)
  }

  socket.on('disconnect', handleDisconnect)
  socket.on('connect', handleConnect)

  return () => {
    clearTimer()
    socket.off('disconnect', handleDisconnect)
    socket.off('connect', handleConnect)
  }
}

/**
 * Starts a new connection attempt now instead of waiting for the next automatic retry.
 *
 * @param socket The game socket; nothing happens while it is connected.
 */
export function reconnectSocket(socket: ConnectionSocket): void {
  if (socket.connected) {
    return
  }

  // Ends the pending retry first: a second CONNECT on the same attempt makes the server close it.
  socket.disconnect()
  socket.connect()
}
