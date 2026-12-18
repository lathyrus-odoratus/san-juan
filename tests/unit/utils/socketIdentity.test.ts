import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { resetSocketOnPlayerChange } from '~~/app/utils/socketIdentity'
import type { PlayerProfile } from '~~/types/player'

const alice: PlayerProfile = { playerId: 'guest-a', provider: 'guest', username: '甲', avatar: null }
const bob: PlayerProfile = { playerId: 'guest-b', provider: 'guest', username: '乙', avatar: null }

function watchPlayer(initial: PlayerProfile | null) {
  const player = ref<PlayerProfile | null>(initial)
  const socket = { disconnect: vi.fn() }
  const resetRoomState = vi.fn()
  const stop = resetSocketOnPlayerChange(() => player.value, socket, resetRoomState)
  return { player, socket, resetRoomState, stop }
}

describe('resetSocketOnPlayerChange', () => {
  it('leaves the connection alone until the player changes', async () => {
    const { socket, resetRoomState } = watchPlayer(alice)
    await nextTick()

    expect(socket.disconnect).not.toHaveBeenCalled()
    expect(resetRoomState).not.toHaveBeenCalled()
  })

  it('drops the connection and the room on logout', async () => {
    const { player, socket, resetRoomState } = watchPlayer(alice)

    player.value = null
    await nextTick()

    expect(resetRoomState).toHaveBeenCalledOnce()
    expect(socket.disconnect).toHaveBeenCalledOnce()
  })

  it('drops the connection when someone else signs in', async () => {
    const { player, socket } = watchPlayer(null)

    player.value = bob
    await nextTick()

    expect(socket.disconnect).toHaveBeenCalledOnce()
  })

  it('reconnects after a nickname change, since chat shows the handshake name', async () => {
    const { player, socket } = watchPlayer(alice)

    player.value = { ...alice, username: '新甲' }
    await nextTick()

    expect(socket.disconnect).toHaveBeenCalledOnce()
  })

  it('keeps the connection when the same player is loaded again', async () => {
    const { player, socket } = watchPlayer(alice)

    player.value = { ...alice, avatar: 'avatar-hash' }
    await nextTick()

    expect(socket.disconnect).not.toHaveBeenCalled()
  })
})
