import { expect, test, type Page } from '@playwright/test'
import type { PlayerProfile } from '../../types/player'
import { waitForHydration } from './utils/hydration'

/**
 * The playerId of the page's own session. Asked from inside the page so it uses the
 * browser's cookies; page.request can still hold the cookies from before a sign-in.
 */
async function currentPlayerId(page: Page): Promise<string> {
  await expect(page.getByRole('button', { name: '登出' })).toBeVisible()
  const profile = await page.evaluate(async () => {
    const response = await fetch('/api/users/info')
    return await response.json() as PlayerProfile
  })
  return profile.playerId
}

test('nickname player can log out and resume as the same player', async ({ page }) => {
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('續玩測試')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  const before = await currentPlayerId(page)

  await page.getByRole('button', { name: '登出' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: '登入後進入大廳' })).toBeVisible()
  await page.getByRole('link', { name: '登入', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByRole('button', { name: '以「續玩測試」繼續' }).click()
  await expect(page).toHaveURL(/\/lobby$/)

  expect(await currentPlayerId(page)).toBe(before)
})

test('"not me" forgets the last nickname', async ({ page }) => {
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('別人')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  await page.getByRole('button', { name: '登出' }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/login')
  await waitForHydration(page)
  await page.getByRole('button', { name: '不是我，清除這個暱稱' }).click()

  await expect(page.getByRole('button', { name: /繼續/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: /繼續/ })).toHaveCount(0)
})

test('a session check answered after login does not log the player out', async ({ page }) => {
  let releaseCheck: () => void = () => {}
  const loggedIn = new Promise<void>((resolve) => {
    releaseCheck = resolve
  })
  let isHeld = false
  // The first client-side check leaves before the login cookie exists; answer it late with
  // the 401 the server gave then.
  await page.route('**/api/users/info', async (route) => {
    if (isHeld) {
      return route.continue()
    }
    isHeld = true
    await loggedIn
    return route.fulfill({ status: 401, json: { statusCode: 401, statusMessage: 'AUTH_ERROR' } })
  })

  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('晚到測試')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  releaseCheck()

  await expect(page.getByRole('button', { name: '登出' })).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByRole('button', { name: '登出' })).toBeVisible()
})

test('someone else signing in on the same tab acts as themselves over the socket', async ({ page }) => {
  // 甲 opens a room and chats, so the socket connects as 甲.
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('甲')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  await page.getByRole('button', { name: '建立私人房間' }).click()
  await expect(page).toHaveURL(/\/room\//)
  await page.getByPlaceholder('輸入訊息…').fill('我是甲')
  await page.getByRole('button', { name: '送出' }).click()
  await expect(page.getByText('我是甲')).toBeVisible()

  // 甲 logs out and 乙 logs in without reloading the tab.
  await page.getByRole('button', { name: '登出' }).click()
  await page.getByRole('link', { name: '登入', exact: true }).click()
  await page.getByRole('button', { name: '不是我，清除這個暱稱' }).click()
  await page.getByPlaceholder('輸入暱稱').fill('乙')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  await page.getByRole('button', { name: '建立私人房間' }).click()
  await expect(page).toHaveURL(/\/room\//)

  // The server must see 乙, who is seated in this room, not 甲.
  await page.getByPlaceholder('輸入訊息…').fill('我是乙')
  await page.getByRole('button', { name: '送出' }).click()
  await expect(page.getByText('我是乙')).toBeVisible()
  await expect(page.getByText('我是甲')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})
