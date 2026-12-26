import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { useGame, type UseGameReturn } from '~~/app/composables/useGame'
import { createTableView } from '../fixtures/gameSnapshot'

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)

function mountGame(): UseGameReturn {
  let game: UseGameReturn | null = null
  mount(defineComponent({
    setup() {
      game = useGame(ref('game-123'))
      return () => h('div')
    }
  }))
  return game!
}

describe('useGame while the socket is down', () => {
  let socket: ReturnType<typeof useNuxtApp>['$gameSocket']
  let emit: ReturnType<typeof vi.fn>

  beforeEach(() => {
    // The real client socket from the plugin, kept off the network.
    socket = useNuxtApp().$gameSocket
    vi.spyOn(socket, 'connect').mockImplementation(() => socket)
    emit = vi.spyOn(socket, 'emit').mockImplementation(() => socket) as unknown as ReturnType<typeof vi.fn>
    socket.connected = true
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(createTableView())
  })

  it('sends an action while connected', () => {
    const game = mountGame()

    game.skipAction()

    expect(emit).toHaveBeenCalledWith('client:skip_action', { gameId: 'game-123' })
    expect(game.actionError.value).toBeNull()
  })

  it('does not send or queue an action while disconnected, and says why', () => {
    const game = mountGame()
    emit.mockReset()
    socket.connected = false

    game.selectRole('Builder')

    expect(emit).not.toHaveBeenCalled()
    expect(game.actionError.value).toBe('連線中斷，這個動作沒有送出。重新連線後請再試一次。')
  })
})
