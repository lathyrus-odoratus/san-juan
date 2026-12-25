import { expect, test, type Page } from '@playwright/test'
import { waitForHydration } from './utils/hydration'

/** The page address as another dev player; null is the plain host. */
function playerUrl(baseURL: string | undefined, number: number | null, path: string): string {
  const url = new URL(path, baseURL)
  url.hostname = number === null ? 'localhost' : `p${number}.localhost`
  return url.href
}

function toggle(page: Page) {
  return page.getByRole('button', { name: /^切換測試玩家/ })
}

async function switchTo(page: Page, name: string): Promise<void> {
  await toggle(page).click()
  await page.getByRole('navigation', { name: '測試玩家' }).getByRole('link', { name }).click()
}

test('one browser starts a four-player game and plays it as each player', async ({ page, baseURL }) => {
  await page.goto('/')
  await toggle(page).click()
  await page.getByRole('button', { name: '開新的四人局' }).click()

  // Player 1 is the first governor; the switcher works above the open role modal.
  await expect(page).toHaveURL(/p1\.localhost.*\/game\//)
  const gamePath = new URL(page.url()).pathname
  await expect(page.getByRole('heading', { name: '選擇你的職業' })).toBeVisible()
  await expect(toggle(page)).toHaveText('1')

  await switchTo(page, '玩家 2')
  await expect(page).toHaveURL(playerUrl(baseURL, 2, gamePath))
  await expect(page.getByLabel('自己的玩家區', { exact: true })).toContainText('玩家 2')
  await expect(page.getByRole('heading', { name: '選擇你的職業' })).toHaveCount(0)
  await expect(toggle(page)).toHaveText('2 → 1')

  // A refresh keeps the player, and the other addresses keep theirs.
  await page.reload()
  await expect(page.getByLabel('自己的玩家區', { exact: true })).toContainText('玩家 2')

  // Player 2's open page follows the turn when player 1 acts elsewhere.
  const playerOne = await page.context().newPage()
  await playerOne.goto(playerUrl(baseURL, 1, gamePath))
  await playerOne.getByRole('button', { name: /礦工/ }).click()
  await playerOne.getByRole('button', { name: '確定' }).click()
  await expect(toggle(playerOne)).toHaveText('1 → 2')
  await expect(toggle(page)).toHaveText('2')
  await expect(page.getByRole('heading', { name: '選擇你的職業' })).toBeVisible()
  await toggle(playerOne).click()
  await expect(playerOne.getByRole('link', { name: '玩家 2' })).toContainText('行動中')
})

test('a dev player address is an ordinary sign-in and leaves localhost alone', async ({ page, baseURL }) => {
  await page.goto(playerUrl(baseURL, 3, '/lobby'))
  await expect(page.getByText('歡迎 玩家 3')).toBeVisible()
  // Only opening a page signs in; the API still answers by the cookie alone.
  const anonymous = await page.context().browser()!.newContext()
  expect((await anonymous.request.get(playerUrl(baseURL, 3, '/api/users/info'))).status()).toBe(401)

  await waitForHydration(page)
  await page.getByRole('button', { name: '登出' }).click()
  await expect(page.getByRole('link', { name: '登入', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('歡迎 玩家 3')).toBeVisible()

  await switchTo(page, '本人')
  await expect(page).toHaveURL(playerUrl(baseURL, null, '/'))
  await expect(page.getByRole('link', { name: '登入', exact: true })).toBeVisible()
})

test('the waiting room can be walked through by switching players', async ({ page, baseURL }) => {
  await page.goto(playerUrl(baseURL, 1, '/lobby'))
  await waitForHydration(page)
  await page.getByRole('button', { name: '建立公開房間' }).click()
  await expect(page).toHaveURL(/\/room\//)
  const roomUrl = page.url()
  const roomCode = (await page.getByText('房間碼：').innerText()).replace('房間碼：', '')

  // Player 4 has no seat yet, so the room sends them to the lobby to join.
  await switchTo(page, '玩家 4')
  await expect(page).toHaveURL(playerUrl(baseURL, 4, '/lobby'))
  await waitForHydration(page)
  await page.getByRole('listitem').filter({ hasText: roomCode }).getByRole('button', { name: '加入房間' }).click()
  await expect(page).toHaveURL(/p4\.localhost.*\/room\//)
  await waitForHydration(page)
  await page.getByRole('button', { name: '準備', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: '玩家 4' })).toContainText('✓ 已準備')

  await switchTo(page, '玩家 1')
  await expect(page).toHaveURL(roomUrl)
  await waitForHydration(page)
  await page.getByRole('listitem').filter({ hasText: '玩家 4' }).getByRole('button', { name: '踢出' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: '玩家 4' })).toHaveCount(0)
  await page.getByRole('button', { name: '離開房間' }).click()
  await expect(page).toHaveURL(playerUrl(baseURL, 1, '/lobby'))
})
