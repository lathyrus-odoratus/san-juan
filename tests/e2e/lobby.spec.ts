import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import type { Room, RoomVisibility } from '../../types/room'
import { waitForHydration } from './utils/hydration'

async function signedInContext(browser: Browser, nickname: string): Promise<BrowserContext> {
  const context = await browser.newContext()
  const response = await context.request.post('/api/auth/guest/login', { data: { nickname } })
  expect(response.ok()).toBe(true)
  return context
}

/**
 * Four nickname players in a room, everyone ready. The first guest's page waits in the room
 * the way a real player does, so the game is entered from the room page.
 */
async function roomWithWaitingPlayer(browser: Browser, visibility: RoomVisibility = 'private'): Promise<{ host: BrowserContext, room: Room, page: Page }> {
  const host = await signedInContext(browser, '房主')
  const room = await (await host.request.post('/api/rooms', { data: { visibility } })).json() as Room
  const guests: BrowserContext[] = []
  for (const nickname of ['阿一', '阿二', '阿三']) {
    const guest = await signedInContext(browser, nickname)
    await guest.request.post(`/api/rooms/${room.roomId}/join`)
    await guest.request.put(`/api/rooms/${room.roomId}/ready`, { data: { isReady: true } })
    guests.push(guest)
  }

  const page = await guests[0]!.newPage()
  await page.goto(`/room/${room.roomId}`)
  await waitForHydration(page)
  await expect(page.getByText('房間碼：')).toContainText(room.roomCode)
  return { host, room, page }
}

async function startGame(host: BrowserContext, room: Room, page: Page): Promise<string> {
  const started = await (await host.request.post(`/api/rooms/${room.roomId}/start`)).json() as Room
  await expect(page).toHaveURL(new RegExp(`/game/${started.gameId}$`))
  return started.gameId ?? ''
}

async function leaveGameToLobby(page: Page): Promise<void> {
  await page.getByRole('button', { name: '離開遊戲' }).click()
  await page.getByRole('button', { name: '確認離開' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
}

test('a player who left a private game returns to it from "my rooms"', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  const gameId = await startGame(host, room, page)
  await leaveGameToLobby(page)

  await expect(page.getByRole('heading', { name: '我的房間' })).toBeVisible()
  await page.getByRole('button', { name: '返回遊戲' }).click()

  await expect(page).toHaveURL(new RegExp(`/game/${gameId}$`))
})

test('a player who left a public game returns to it from the public list (#25)', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser, 'public')
  const gameId = await startGame(host, room, page)
  await leaveGameToLobby(page)

  const publicRow = page.locator('h2:has-text("公開房間列表") + ul > li', { hasText: room.roomCode })
  await expect(publicRow.getByRole('button', { name: '加入房間' })).toHaveCount(0)
  await publicRow.getByRole('button', { name: '返回遊戲' }).click()
  await expect(page).toHaveURL(new RegExp(`/game/${gameId}$`))

  // Someone outside the game sees the room but no way in.
  const outsider = await (await signedInContext(browser, '路人')).newPage()
  await outsider.goto('/lobby')
  await waitForHydration(outsider)
  const outsiderRow = outsider.locator('h2:has-text("公開房間列表") + ul > li', { hasText: room.roomCode })
  await expect(outsiderRow).toContainText('狀態：playing')
  await expect(outsiderRow.getByRole('button')).toHaveCount(0)
})

test('creating a room after leaving a game stays in the new room', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  await startGame(host, room, page)
  await leaveGameToLobby(page)

  await page.getByRole('button', { name: '建立私人房間' }).click()
  await expect(page).toHaveURL(/\/room\/room_/)
  const newRoomPath = new URL(page.url()).pathname
  expect(newRoomPath).not.toBe(`/room/${room.roomId}`)

  // The old room's game status must not pull the player back to its table.
  await page.waitForTimeout(1000)
  await expect(page).toHaveURL(new RegExp(`${newRoomPath}$`))
  await expect(page.getByText('狀態：waiting')).toBeVisible()
})

test('logging out inside a private room goes to the home page', async ({ page }) => {
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('私房')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  await page.getByRole('button', { name: '建立私人房間' }).click()
  await expect(page).toHaveURL(/\/room\//)
  const roomCode = (await page.getByText('房間碼：').innerText()).replace('房間碼：', '')

  await page.getByRole('button', { name: '登出' }).click()

  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: '登入後進入大廳' })).toBeVisible()
  // The room page sees its room cleared once the player is gone; it must not pull the page to the lobby.
  await page.waitForTimeout(1000)
  await expect(page).toHaveURL('/')
  await expect(page.getByText(roomCode)).toHaveCount(0)
})

test('a private room stays out of the public list when its updates reach the lobby', async ({ browser, page }) => {
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('房主戊')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  await page.getByRole('button', { name: '建立私人房間' }).click()
  await expect(page).toHaveURL(/\/room\//)
  const roomId = new URL(page.url()).pathname.split('/room/')[1] ?? ''
  const roomCode = (await page.getByText('房間碼：').innerText()).replace('房間碼：', '')

  // Back in the lobby, the socket is still in the room and hears when someone joins.
  await page.goBack()
  await expect(page).toHaveURL(/\/lobby$/)
  const guest = await signedInContext(browser, '訪客己')
  await guest.request.post(`/api/rooms/${roomId}/join`)

  await expect(page.getByRole('heading', { name: '我的房間' })).toBeVisible()
  await page.waitForTimeout(1000)
  // Other tests leave public rooms behind, so check this room only: listed once, under "my rooms".
  await expect(page.getByText(`房間代碼：${roomCode}`)).toHaveCount(1)
})

test('a player kicked while offline goes back to the lobby once reconnected (#33)', async ({ browser }) => {
  const { host, room, page } = await roomWithWaitingPlayer(browser)
  const { players } = await (await host.request.get(`/api/rooms/${room.roomId}`)).json() as Room
  // Seated right after the host: the guest whose page is open.
  const kickedPlayerId = players[1]!.playerId

  // Cut the socket only. The poll already waiting on the server still gets one answer, so let a
  // harmless update use it up; the next poll fails and the page is disconnected.
  const disconnected = page.waitForEvent('requestfailed', request => request.url().includes('/socket.io/'))
  await page.route('**/socket.io/**', route => route.abort())
  await host.request.put(`/api/rooms/${room.roomId}/ready`, { data: { isReady: true } })
  await disconnected

  await host.request.post(`/api/rooms/${room.roomId}/kick/${kickedPlayerId}`)
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/room\//)
  await page.unroute('**/socket.io/**')

  await expect(page).toHaveURL(/\/lobby$/, { timeout: 15000 })
})
