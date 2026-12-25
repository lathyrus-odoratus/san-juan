import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import type { Room, RoomVisibility } from '../../../types/room'
import { waitForHydration } from './hydration'

export async function signedInContext(browser: Browser, nickname: string): Promise<BrowserContext> {
  const context = await browser.newContext()
  const response = await context.request.post('/api/auth/guest/login', { data: { nickname } })
  expect(response.ok()).toBe(true)
  return context
}

/**
 * Four nickname players in a room, everyone ready. The first guest's page waits in the room
 * the way a real player does, so the game is entered from the room page.
 */
export async function roomWithWaitingPlayer(browser: Browser, visibility: RoomVisibility = 'private', guestNicknames = ['阿一', '阿二', '阿三']): Promise<{ host: BrowserContext, room: Room, page: Page }> {
  const host = await signedInContext(browser, '房主')
  const room = await (await host.request.post('/api/rooms', { data: { visibility } })).json() as Room
  const guests: BrowserContext[] = []
  for (const nickname of guestNicknames) {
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

export async function startGame(host: BrowserContext, room: Room, page: Page): Promise<string> {
  const started = await (await host.request.post(`/api/rooms/${room.roomId}/start`)).json() as Room
  await expect(page).toHaveURL(new RegExp(`/game/${started.gameId}$`))
  return started.gameId ?? ''
}
