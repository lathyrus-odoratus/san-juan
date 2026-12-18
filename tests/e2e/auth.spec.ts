import { expect, test } from '@playwright/test'
import type { PlayerProfile } from '../../types/player'
import { waitForHydration } from './utils/hydration'

test('nickname player can log out and resume as the same player', async ({ page }) => {
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('續玩測試')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  const before = await (await page.request.get('/api/users/info')).json() as PlayerProfile

  await page.getByRole('button', { name: '登出' }).click()
  await page.getByRole('link', { name: '登入' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByRole('button', { name: '以「續玩測試」繼續' }).click()
  await expect(page).toHaveURL(/\/lobby$/)

  const after = await (await page.request.get('/api/users/info')).json() as PlayerProfile
  expect(after.playerId).toBe(before.playerId)
})

test('"not me" forgets the last nickname', async ({ page }) => {
  await page.goto('/login')
  await waitForHydration(page)
  await page.getByPlaceholder('輸入暱稱').fill('別人')
  await page.getByRole('button', { name: '以暱稱遊玩' }).click()
  await expect(page).toHaveURL(/\/lobby$/)
  await page.getByRole('button', { name: '登出' }).click()

  await page.goto('/login')
  await waitForHydration(page)
  await page.getByRole('button', { name: '不是我，清除這個暱稱' }).click()

  await expect(page.getByRole('button', { name: /繼續/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: /繼續/ })).toHaveCount(0)
})
