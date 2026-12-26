import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import GamePage from '~~/app/pages/game/[id].vue'
import type { GameLoadError } from '~~/app/composables/useGame'
import type { GameLogEntry, GameResult, GameView } from '~~/types/game'
import { createTableView, VIEWER_ID } from '../fixtures/gameSnapshot'

const push = vi.fn()
const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }))
const route = {
  params: { id: 'game-123' },
  query: {} as Record<string, string>
}

vi.mock('#app/composables/router', () => ({
  navigateTo,
  useRoute: () => route,
  useRouter: () => ({ push })
}))

vi.mock('~~/app/composables/useAuth', () => ({
  useAuth: () => ({ player: ref({ playerId: VIEWER_ID, username: 'You', avatar: null }) })
}))

const game = {
  snapshot: ref<GameView | null>(null),
  log: ref<GameLogEntry[]>([]),
  result: ref<GameResult | null>(null),
  loadError: ref<GameLoadError | null>(null),
  actionError: ref<string | null>(null),
  isLoading: ref(false),
  isDisconnected: ref(false),
  reload: vi.fn(),
  reconnect: vi.fn(),
  selectRole: vi.fn(),
  skipAction: vi.fn(),
  build: vi.fn(),
  produce: vi.fn(),
  trade: vi.fn(),
  council: vi.fn(),
  discard: vi.fn()
}

vi.mock('~~/app/composables/useGame', () => ({
  useGame: () => game
}))

async function clickButton(wrapper: ReturnType<typeof mount>, text: string): Promise<void> {
  await wrapper.findAll('button').find(button => button.text() === text)?.trigger('click')
}

describe('game page', () => {
  beforeEach(() => {
    push.mockReset()
    navigateTo.mockReset()
    route.query = {}
    game.snapshot.value = createTableView()
    game.log.value = []
    game.result.value = null
    game.loadError.value = null
    game.actionError.value = null
    game.isLoading.value = false
    game.isDisconnected.value = false
    game.reconnect.mockReset()
    game.selectRole.mockReset()
  })

  it('shows a confirmation dialog before leaving the game', async () => {
    const wrapper = mount(GamePage)

    expect(wrapper.text()).not.toContain('確認離開遊戲？')
    await clickButton(wrapper, '離開遊戲')

    expect(wrapper.text()).toContain('確認離開遊戲？')
    expect(wrapper.text()).toContain('牌局會保留在伺服器上，之後可以從房間回到遊戲繼續。')
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('stays on the game page when canceling leave', async () => {
    const wrapper = mount(GamePage)

    await clickButton(wrapper, '離開遊戲')
    await clickButton(wrapper, '取消')

    expect(wrapper.text()).not.toContain('確認離開遊戲？')
    expect(push).not.toHaveBeenCalled()
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('returns to the lobby when confirming leave from an active game', async () => {
    const wrapper = mount(GamePage)

    await clickButton(wrapper, '離開遊戲')
    await clickButton(wrapper, '確認離開')

    expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/lobby')
  })

  it('returns to lobby when the game could not be loaded', async () => {
    game.snapshot.value = null
    game.loadError.value = 'GAME_NOT_FOUND'
    const wrapper = mount(GamePage)

    await clickButton(wrapper, '離開遊戲')
    await clickButton(wrapper, '確認離開')

    expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/lobby')
  })

  it('explains a missing game and links back to the lobby', () => {
    game.snapshot.value = null
    game.loadError.value = 'GAME_NOT_FOUND'
    const wrapper = mount(GamePage)

    expect(wrapper.get('[aria-label="牌局載入失敗"]').text()).toContain('找不到這局遊戲')
    expect(wrapper.find('[aria-label="遊戲桌面"]').exists()).toBe(false)
  })

  it('offers Discord login when the session is missing', () => {
    game.snapshot.value = null
    game.loadError.value = 'AUTH_ERROR'
    const wrapper = mount(GamePage)

    expect(wrapper.get('[aria-label="牌局載入失敗"]').text()).toContain('Discord 登入')
  })

  it('sends the chosen role to the server', async () => {
    const wrapper = mount(GamePage)

    await wrapper.findAll('.role-card').find(button => button.text().includes('Producer'))?.trigger('click')
    await clickButton(wrapper, '確定')

    expect(game.selectRole).toHaveBeenCalledWith('Producer')
  })

  it('shows the latest log entry first in the guide', () => {
    game.log.value = [
      { id: '1', gameId: 'game-123', type: 'SELECT_ROLE', createdAt: 1, payload: { playerId: 'alice', role: 'Builder' } },
      { id: '2', gameId: 'game-123', type: 'SKIP_ACTION', createdAt: 2, payload: { playerId: 'bob' } }
    ]
    const wrapper = mount(GamePage)
    const entries = wrapper.get('[aria-label="遊戲指引"]').findAll('li').map(item => item.text())

    expect(entries).toEqual(['輪到 You 選擇職業', 'Bob 跳過', 'Alice 選擇了建築師'])
  })

  it('leaves out log entries of a type it does not know and shows the rest', () => {
    // #51: a log type the page has no sentence for must not break the page.
    const unknownEntry = { id: '2', gameId: 'game-123', type: 'LIBRARY_USED', createdAt: 2, payload: { playerId: 'bob' } }
    game.log.value = [
      { id: '1', gameId: 'game-123', type: 'SELECT_ROLE', createdAt: 1, payload: { playerId: 'alice', role: 'Builder' } },
      unknownEntry as unknown as GameLogEntry
    ]
    const wrapper = mount(GamePage)
    const entries = wrapper.get('[aria-label="遊戲指引"]').findAll('li').map(item => item.text())

    expect(entries).toEqual(['輪到 You 選擇職業', 'Alice 選擇了建築師'])
  })

  it('shows server errors to the player', () => {
    game.actionError.value = '現在不能這樣做，可能還沒輪到你，或選擇不符合規則。'
    const wrapper = mount(GamePage)

    expect(wrapper.get('[role="alert"]').text()).toContain('現在不能這樣做')
  })

  it('toggles settings modes from the drawer', async () => {
    const wrapper = mount(GamePage)

    await wrapper.get('[aria-label="開啟操作面板"]').trigger('click')
    const buttons = wrapper.findAll('.segmented-control button')
    await buttons.find(button => button.text() === 'always')?.trigger('click')
    await buttons.find(button => button.text() === 'compact')?.trigger('click')

    expect(wrapper.findAll('.player-panel__details--always').length).toBe(3)
    expect(wrapper.get('[aria-label="自己的手牌"]').text()).not.toContain('cost')
  })

  it('shows the final ranking when the game is over', () => {
    game.snapshot.value = { ...createTableView(), phase: 'GAME_END' }
    game.result.value = {
      gameId: 'game-123',
      isGameOver: true,
      winner: 'alice',
      players: [
        { playerId: 'you', username: 'You', score: 18, isWinner: false },
        { playerId: 'alice', username: 'Alice', score: 24, isWinner: true }
      ]
    }
    const wrapper = mount(GamePage)

    expect(wrapper.text()).toContain('勝者：Alice')
    expect(wrapper.text()).toContain('24 VP')
  })

  it('covers the table with the disconnect overlay while the connection is down', async () => {
    const wrapper = mount(GamePage)
    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false)

    game.isDisconnected.value = true
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[role="alertdialog"]').text()).toContain('正在嘗試重新連線，請稍候…')
  })

  it('reconnects or goes to the lobby from the disconnect overlay', async () => {
    game.isDisconnected.value = true
    const wrapper = mount(GamePage)

    await clickButton(wrapper, '手動重連')
    expect(game.reconnect).toHaveBeenCalledOnce()

    await clickButton(wrapper, '返回大廳')
    expect(push).toHaveBeenCalledWith('/lobby')
  })

  it('removes the disconnect overlay once the connection is back', async () => {
    game.isDisconnected.value = true
    const wrapper = mount(GamePage)

    game.isDisconnected.value = false
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false)
  })
})
